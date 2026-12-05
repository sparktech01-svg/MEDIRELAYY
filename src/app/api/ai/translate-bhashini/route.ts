import { NextRequest, NextResponse } from "next/server";
import { INDIAN_LANGUAGES } from "@/lib/data/indian-languages";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { text, target_language, source_language = "en" } = await req.json();

    if (!text || !target_language) {
      return NextResponse.json({ error: "Missing text or target_language" }, { status: 400 });
    }

    if (target_language === "en") {
      return NextResponse.json({ ok: true, translated_text: text, target_language: "en" });
    }

    const langInfo = INDIAN_LANGUAGES[target_language as keyof typeof INDIAN_LANGUAGES];
    const targetName = langInfo ? `${langInfo.name} (${langInfo.script})` : target_language;

    // 1. Try Bhashini ULCA API if environment credentials exist
    const bhashiniApiKey = process.env.BHASHINI_API_KEY;
    const bhashiniUserId = process.env.BHASHINI_USER_ID;
    const bhashiniPipelineId = process.env.BHASHINI_PIPELINE_ID;

    if (bhashiniApiKey && bhashiniUserId && bhashiniPipelineId) {
      try {
        const bhashiniResp = await fetch(
          "https://dhruva-api.bhashini.gov.in/services/inference/pipeline",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: bhashiniApiKey,
              userID: bhashiniUserId,
              ulcaApiKey: bhashiniApiKey,
            },
            body: JSON.stringify({
              pipelineTasks: [
                {
                  taskType: "translation",
                  config: {
                    language: {
                      sourceLanguage: source_language,
                      targetLanguage: target_language,
                    },
                  },
                },
              ],
              inputData: {
                input: [{ source: text }],
              },
            }),
          }
        );

        if (bhashiniResp.ok) {
          const bhashiniData = await bhashiniResp.json();
          const translated =
            bhashiniData?.pipelineResponse?.[0]?.output?.[0]?.target || "";
          if (translated) {
            return NextResponse.json({
              ok: true,
              translated_text: translated,
              provider: "bhashini",
              target_language,
            });
          }
        }
      } catch (bhashiniErr) {
        console.warn("[Bhashini] Direct API call error, falling back to Gemini:", bhashiniErr);
      }
    }

    // 2. Try Google Cloud Translation API if GOOGLE_TRANSLATE_API_KEY is configured
    const googleTranslateKey = process.env.GOOGLE_TRANSLATE_API_KEY;
    if (googleTranslateKey) {
      try {
        const gtResp = await fetch(
          `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(googleTranslateKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              q: text,
              source: source_language,
              target: target_language,
              format: "text",
            }),
          }
        );
        if (gtResp.ok) {
          const gtData = await gtResp.json();
          const translated = gtData?.data?.translations?.[0]?.translatedText || "";
          if (translated) {
            return NextResponse.json({
              ok: true,
              translated_text: translated,
              provider: "google-translate",
              target_language,
            });
          }
        }
      } catch (gtErr) {
        console.warn("[GoogleTranslate] Error, falling back:", gtErr);
      }
    }

    // 3. Free Zero-Key Translation (MyMemory API)
    try {
      const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        text.slice(0, 480)
      )}&langpair=${encodeURIComponent(source_language)}|${encodeURIComponent(target_language)}`;
      const mmResp = await fetch(mmUrl, { cache: "no-store" });
      if (mmResp.ok) {
        const mmData = await mmResp.json();
        const translated = mmData?.responseData?.translatedText || "";
        if (translated && mmData?.responseStatus === 200) {
          return NextResponse.json({
            ok: true,
            translated_text: translated,
            provider: "mymemory-free",
            target_language,
          });
        }
      }
    } catch (mmErr) {
      console.warn("[MyMemory] Error, falling back to Gemini:", mmErr);
    }

    // 4. High-Performance Fallback: Use Gemini for Medical Indian Translation
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return NextResponse.json({ error: "Translation API credentials not found" }, { status: 500 });
    }

    const prompt = `You are a medical translator specializing in Indian regional languages for healthcare patients.
Translate the following medical laboratory report / doctor notes accurately into ${targetName}.

RULES:
- Preserve all numbers, units (e.g. g/dL, cumm, mg/dL), and critical diagnostic terms.
- Use natural, patient-friendly phrasing in ${targetName} that an Indian patient or family member can understand.
- Output ONLY the translated text without explanations, conversational fillers, or markdown formatting.

Text to translate:
"${text}"`;

    const models = [
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-flash-latest",
      "gemini-2.5-flash",
      "gemini-3.5-flash",
    ];
    let translatedResult = "";
    let lastError = "";

    for (const model of models) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-goog-api-key": geminiApiKey,
            },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1 },
            }),
          }
        );

        if (resp.ok) {
          const json = await resp.json();
          translatedResult = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
          if (translatedResult) break;
        } else {
          lastError = `Model ${model} HTTP ${resp.status}`;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        console.warn(`[Translate] Model ${model} failed:`, err);
      }
    }

    if (!translatedResult) {
      return NextResponse.json(
        { ok: false, error: `Translation could not be generated (${lastError || "no response"})` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      translated_text: translatedResult,
      provider: "gemini-indic",
      target_language,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Translation error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
