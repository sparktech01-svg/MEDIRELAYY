export interface LanguageInfo {
  name: string;
  script: string;
  bhashiniCode: string;
}

export const INDIAN_LANGUAGES: Record<string, LanguageInfo> = {
  hi: { name: "Hindi", script: "हिंदी", bhashiniCode: "hi" },
  te: { name: "Telugu", script: "తెలుగు", bhashiniCode: "te" },
  ta: { name: "Tamil", script: "தமிழ்", bhashiniCode: "ta" },
  ml: { name: "Malayalam", script: "മലയാളം", bhashiniCode: "ml" },
  kn: { name: "Kannada", script: "ಕನ್ನಡ", bhashiniCode: "kn" },
  mr: { name: "Marathi", script: "मराठी", bhashiniCode: "mr" },
  bn: { name: "Bengali", script: "বাংলা", bhashiniCode: "bn" },
  gu: { name: "Gujarati", script: "ગુજરાતી", bhashiniCode: "gu" },
  pa: { name: "Punjabi", script: "ਪੰਜਾਬੀ", bhashiniCode: "pa" },
  or: { name: "Odia", script: "ଓଡ଼ିଆ", bhashiniCode: "or" },
};
