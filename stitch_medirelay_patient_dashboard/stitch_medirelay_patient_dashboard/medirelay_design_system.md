# MediRelay Design System

MediRelay is an AI-powered patient medical history management and doctor handoff platform. This design system provides a trustworthy, calming, and exceptionally crafted mobile healthcare experience tailored for Android smartphones.

```yaml
system:
  name: MediRelay Design System
  version: 1.0.0
  platform: Android Mobile (390x884 viewport)
  theme: light

colors:
  primary: "#1769AA" # Deep medical blue
  primary-container: "#EAF4FC" # Soft sky blue
  on-primary: "#FFFFFF" # White text on deep blue
  on-primary-container: "#0C3B61" # Deep navy on sky blue
  
  secondary: "#00838F" # Medical teal accent
  secondary-container: "#E0F7FA" # Light teal container
  on-secondary: "#FFFFFF"
  on-secondary-container: "#004D40"

  light-surface: "#FFFFFF" # Pure white cards
  light-surface-container-low: "#F7FAFD" # Light cool white background
  light-surface-container: "#EDF3F9" # Subtle card borders & soft fills
  light-surface-container-high: "#E2ECF5" # Dividers and subtle badges
  light-on-surface: "#172B4D" # Dark navy primary text
  light-on-surface-variant: "#4A5D78" # Muted slate for secondary labels
  light-outline: "#D2E0EE" # Delicate border stroke

  success: "#1E8E3E" # Soft medical green
  success-container: "#E6F4EA" # Soft green pill background
  on-success: "#FFFFFF"
  on-success-container: "#137333"

  warning: "#D97706" # Soft amber
  warning-container: "#FEF3C7" # Soft amber background
  on-warning: "#FFFFFF"
  on-warning-container: "#B45309"

  error: "#D93025" # Clinical alert red
  error-container: "#FCE8E6"
  on-error: "#FFFFFF"
  on-error-container: "#C5221F"

typography:
  fontFamily:
    headline: "'Plus Jakarta Sans', sans-serif"
    body: "'Inter', sans-serif"
    mono: "'JetBrains Mono', monospace"

  fontSize:
    display-lg: ["2.25rem", { lineHeight: "2.75rem", fontWeight: "700" }]
    display-lg-mobile: ["1.75rem", { lineHeight: "2.25rem", fontWeight: "700" }]
    headline-lg: ["1.5rem", { lineHeight: "2rem", fontWeight: "700" }]
    headline-lg-mobile: ["1.25rem", { lineHeight: "1.75rem", fontWeight: "700" }]
    headline-md: ["1.25rem", { lineHeight: "1.75rem", fontWeight: "600" }]
    headline-md-mobile: ["1.125rem", { lineHeight: "1.5rem", fontWeight: "600" }]
    headline-sm: ["1.125rem", { lineHeight: "1.5rem", fontWeight: "600" }]
    headline-sm-mobile: ["1rem", { lineHeight: "1.375rem", fontWeight: "600" }]
    body-lg: ["1rem", { lineHeight: "1.5rem", fontWeight: "400" }]
    body-md: ["0.875rem", { lineHeight: "1.25rem", fontWeight: "400" }]
    body-sm: ["0.75rem", { lineHeight: "1rem", fontWeight: "400" }]
    label-lg: ["0.875rem", { lineHeight: "1.25rem", fontWeight: "600" }]
    label-md: ["0.75rem", { lineHeight: "1rem", fontWeight: "600" }]
    label-sm: ["0.6875rem", { lineHeight: "0.875rem", fontWeight: "600" }]

borderRadius:
  sm: "0.375rem"
  md: "0.75rem"
  lg: "1rem"
  xl: "1.25rem"
  full: "9999px"

boxShadow:
  sm: "0 1px 2px 0 rgba(23, 43, 77, 0.05)"
  md: "0 4px 12px -2px rgba(23, 43, 77, 0.08), 0 2px 6px -2px rgba(23, 43, 77, 0.04)"
  lg: "0 10px 24px -4px rgba(23, 43, 77, 0.10), 0 4px 8px -2px rgba(23, 43, 77, 0.04)"
```

## Visual Language & Voice
- **Tone**: Empathetic, precise, reliable, clinical yet warm.
- **Elevation**: Light, natural depth using diffuse navy drop shadows rather than heavy black cast shadows.
- **Android Shell**: Standard Android status bar (clock 9:41, battery, Wi-Fi, 5G), clean top bar with notification bell, sticky bottom navigation with ripple-friendly touch targets.
- **Medical Imagery**: High-fidelity clinical radiological greyscale thumbnails (never cartoons or abstract vector clip art).

## Components Index
- `top-header`: MediRelay brand, patient greeting, avatar, and notification bell indicator.
- `patient-id-card`: Clinical ID badge with photo, blood group pill, age, and ID token.
- `stat-metric-card`: 4-column overview of consultations, prescriptions, labs, imaging.
- `medicine-card`: Time badge, food timing, dose, status, and action buttons.
- `timeline-node`: Vertical track with connected node markers, category icons, timestamps.
- `lab-report-card`: Diagnostic title, clinical provider, status, and parameter tables.
- `imaging-card`: High-contrast grayscale radiograph thumbnail with DICOM viewer modal.
- `appointment-card`: Doctor credential badge, countdown, location, and reschedule actions.
- `bottom-nav`: Android standard 4-tab bar (Home, Timeline, Records, Profile).
