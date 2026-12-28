/**
 * Konfigurasi portofolio. Website berjalan dari file lokal:
 * data ada di data.js, gambar di folder assets/.
 */
window.PORTFOLIO_CONFIG = {
  GAS_WEB_APP_URL: '',

  ownerName: 'Farhadian Rosandi',
  location: 'Jakarta, Indonesia',
  availability: 'Open for freelance and full-time roles',

  // Contact settings (replace with real contact details before deploy)
  whatsappNumber: '6285157457070',
  whatsappTemplate:
    'Hello Farhadian, I saw your portfolio and would like to discuss a graphic design project.',
  email: 'farhadianrp@gmail.com',

  // Navbar brand logo (leave empty to display "Byrosandi®" text; or set URL/Drive link, also editable via Sheet "About")
  navbarLogoUrl: 'assets/main-logo/ROSND Logo_Main Logo.png',
  heroSkyUrl: '',

  // Resume / CV file (Google Drive link or local PDF path)
  cvUrl: 'https://drive.google.com/uc?export=download&id=1emKR7tF_RXnLxSvYAjH6buKlRGlGBmao',
  cvFileName: 'Farhadian-Rosandi-CV.pdf',

  // Hero & About owner portraits (Google Drive share link or relative image path)
  portraitUrl: 'assets/about-me/foto-hero.jpeg',
  aboutPortraitUrl: 'assets/about-me/foto-aboutme.png',

  // Default Experience side bio & Workflow tools (overridable via Sheet "About" in Google Spreadsheet)
  aboutHeading: 'A glimpse into my creative journey.',
  aboutBio:
    'Graphic designer based in Surabaya, with 8 years of experience turning ideas into visual solutions. Specializing in brand identity, marketing communication, campaign visuals, and creative design across digital and print media.',
  workflowTools: [
    'Photoshop',
    'Illustrator',
    'InDesign',
    'CorelDRAW',
    'Framer',
    'CapCut',
    'Claude',
    'Gemini',
    'ChatGPT',
    'Antigravity'
  ],

  // Social links (Footer displays Instagram and LinkedIn)
  socials: [
    { key: 'instagram', label: 'Instagram', handle: '@farhadianr_', url: 'https://www.instagram.com/farhadianr_/' },
    { key: 'linkedin', label: 'LinkedIn', handle: 'in/farhadianrp', url: 'https://www.linkedin.com/in/farhadianrp/' }
  ]
};
