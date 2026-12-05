import React from "react";

/**
 * Flat-vector editorial illustrations using the unified MediRelay Navy/Blue/Light-Blue theme.
 */

export function MaleAndFemaleDoctorsIllustration({
  className = "w-64 h-44",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 320 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Male doctor and female doctor in white coats with stethoscopes"
    >
      {/* Unified Light Blue Backdrop */}
      <ellipse cx="160" cy="186" rx="130" ry="16" fill="#DCE7F2" />
      <path
        d="M36 178C36 105 90 42 160 42C230 42 284 105 284 178H36Z"
        fill="#EAF3FC"
      />
      <rect x="122" y="24" width="76" height="52" rx="10" fill="#FFFFFF" stroke="#DCE7F2" strokeWidth="2" />
      <path d="M160 36V56M150 46H170" stroke="#2878C8" strokeWidth="4" strokeLinecap="round" />

      {/* ===== MALE DOCTOR (LEFT) ===== */}
      <path
        d="M52 184C52 146 72 126 106 126C140 126 158 146 158 184H52Z"
        fill="#FFFFFF"
        stroke="#DCE7F2"
        strokeWidth="2"
      />
      <path d="M92 126L106 164L120 126H92Z" fill="#EAF3FC" />
      <path d="M103 132L106 162L109 132L106 127L103 132Z" fill="#173B67" />
      <path d="M92 126L84 148L98 154L92 126Z" fill="#F5F9FE" stroke="#DCE7F2" strokeWidth="1.2" />
      <path d="M120 126L128 148L114 154L120 126Z" fill="#F5F9FE" stroke="#DCE7F2" strokeWidth="1.2" />
      <rect x="98" y="106" width="16" height="22" rx="6" fill="#F4C7A1" />
      <circle cx="106" cy="86" r="24" fill="#F7D2B2" />
      <path
        d="M82 82C82 64 95 56 108 56C122 56 131 66 130 82C124 73 114 70 104 70C94 70 86 75 82 82Z"
        fill="#172B45"
      />
      <path
        d="M85 90C87 104 96 111 106 111C116 111 125 104 127 90C123 95 116 98 106 98C96 98 89 95 85 90Z"
        fill="#334155"
      />
      <circle cx="98" cy="84" r="2.2" fill="#172B45" />
      <circle cx="114" cy="84" r="2.2" fill="#172B45" />
      <path d="M101 95C104 97 108 97 111 95" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M86 128C86 146 96 154 106 154C116 154 126 146 126 128"
        stroke="#173B67"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="127" cy="149" r="5" fill="#2878C8" stroke="#FFFFFF" strokeWidth="1.5" />
      <rect x="122" y="156" width="18" height="14" rx="3" fill="#EAF3FC" stroke="#9EC5EB" strokeWidth="1.2" />

      {/* ===== FEMALE DOCTOR (RIGHT) ===== */}
      <path
        d="M186 78C184 96 184 114 190 124H238C244 114 244 96 242 78H186Z"
        fill="#172B45"
      />
      <path
        d="M164 184C164 147 183 128 214 128C245 128 264 147 264 184H164Z"
        fill="#FFFFFF"
        stroke="#DCE7F2"
        strokeWidth="2"
      />
      <path d="M200 128L214 162L228 128H200Z" fill="#EAF3FC" />
      <path d="M200 128L192 150L206 154L200 128Z" fill="#F5F9FE" stroke="#DCE7F2" strokeWidth="1.2" />
      <path d="M228 128L236 150L222 154L228 128Z" fill="#F5F9FE" stroke="#DCE7F2" strokeWidth="1.2" />
      <rect x="206" y="108" width="16" height="22" rx="6" fill="#F4C7A1" />
      <circle cx="214" cy="88" r="22" fill="#F7D2B2" />
      <path
        d="M192 84C193 66 204 58 216 58C229 58 237 68 236 84C231 74 221 71 211 72C202 73 196 78 192 84Z"
        fill="#172B45"
      />
      <circle cx="206" cy="88" r="2.2" fill="#172B45" />
      <circle cx="222" cy="88" r="2.2" fill="#172B45" />
      <path d="M209 98C212 101 216 101 219 98" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M195 130C195 147 204 155 214 155C224 155 233 147 233 130"
        stroke="#173B67"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="195" cy="150" r="5" fill="#2878C8" stroke="#FFFFFF" strokeWidth="1.5" />
      <rect x="142" y="148" width="44" height="32" rx="6" fill="#173B67" />
      <rect x="147" y="153" width="34" height="22" rx="3" fill="#FFFFFF" />
      <path d="M153 160H174M153 166H168" stroke="#2878C8" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function MaleDoctorAvatar({
  className = "w-12 h-12",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Male doctor profile illustration"
    >
      <circle cx="40" cy="40" r="40" fill="#EAF3FC" />
      <clipPath id="doc-avatar-clip">
        <circle cx="40" cy="40" r="38" />
      </clipPath>
      <g clipPath="url(#doc-avatar-clip)">
        <path d="M12 82C12 61 24 52 40 52C56 52 68 61 68 82H12Z" fill="#FFFFFF" />
        <path d="M32 52L40 72L48 52H32Z" fill="#EAF3FC" />
        <path d="M38.5 55L40 70L41.5 55L40 52L38.5 55Z" fill="#173B67" />
        <rect x="35" y="42" width="10" height="12" rx="4" fill="#F4C7A1" />
        <circle cx="40" cy="31" r="14" fill="#F7D2B2" />
        <path
          d="M26 28C27 18 33 14 41 14C49 14 54 19 54 28C50 23 45 21 39 21C34 21 29 24 26 28Z"
          fill="#172B45"
        />
        <path
          d="M27 33C29 41 34 45 40 45C46 45 51 41 53 33C50 36 46 38 40 38C34 38 30 36 27 33Z"
          fill="#334155"
        />
        <circle cx="35" cy="30" r="1.4" fill="#172B45" />
        <circle cx="45" cy="30" r="1.4" fill="#172B45" />
        <path d="M37 36C39 37.5 41 37.5 43 36" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
        <path
          d="M28 54C28 65 33 69 40 69C47 69 52 65 52 54"
          stroke="#2878C8"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function PatientSplashIllustration({
  className = "w-64 h-44",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 320 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Patient digital health record shield illustration"
    >
      <path
        d="M16 155C68 128 135 128 190 148C242 166 282 150 304 134V188C304 194 298 198 290 198H30C22 198 16 194 16 188V155Z"
        fill="#EAF3FC"
      />
      <rect x="92" y="28" width="112" height="148" rx="16" fill="#FFFFFF" stroke="#DCE7F2" strokeWidth="3" />
      <rect x="104" y="44" width="88" height="106" rx="8" fill="#F5F9FE" />
      <circle cx="148" cy="162" r="4" fill="#DCE7F2" />
      <path
        d="M116 86H132L139 70L148 102L155 80L161 90L168 86H180"
        stroke="#2878C8"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="118" y="114" width="60" height="6" rx="3" fill="#DCE7F2" />
      <rect x="118" y="126" width="44" height="6" rx="3" fill="#EAF3FC" />

      <rect x="52" y="88" width="58" height="92" rx="12" fill="#FFFFFF" stroke="#2878C8" strokeWidth="2.5" />
      <circle cx="81" cy="116" r="12" fill="#EAF3FC" />
      <path d="M81 110V122M75 116H87" stroke="#173B67" strokeWidth="3" strokeLinecap="round" />
      <rect x="64" y="138" width="34" height="5" rx="2.5" fill="#9EC5EB" />
      <rect x="64" y="148" width="24" height="5" rx="2.5" fill="#DCE7F2" />

      <path
        d="M226 68L262 82V112C262 135 246 154 226 162C206 154 190 135 190 112V82L226 68Z"
        fill="#173B67"
        stroke="#FFFFFF"
        strokeWidth="4"
      />
      <path d="M226 96V124M212 110H240" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}

export function MedicalHandoffIllustration({
  className = "w-28 h-28",
}: {
  tone?: "blue" | "purple";
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Medical handoff report clipboard illustration"
    >
      <circle cx="60" cy="60" r="54" fill="#EAF3FC" />
      <rect x="32" y="24" width="52" height="68" rx="8" fill="#FFFFFF" stroke="#DCE7F2" strokeWidth="2.5" />
      <rect x="46" y="18" width="24" height="10" rx="4" fill="#173B67" />
      <path d="M42 44H74M42 56H74M42 68H62" stroke="#9EC5EB" strokeWidth="4" strokeLinecap="round" />
      <circle cx="84" cy="84" r="16" fill="#2878C8" stroke="#FFFFFF" strokeWidth="3" />
      <path d="M84 77V91M77 84H91" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
