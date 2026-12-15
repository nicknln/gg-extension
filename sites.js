// Sites that get a IT tip card. Used by content.js and popup.js.
const TIP_SITES = [
  { url: "https://ggauth.okta-emea.com/oauth2/", message: "Sign in with your giffgaff Okta username and password." },
  { url: "https://ggauth.oktapreview.com/oauth2/", message: "Sign in with your giffgaff Okta username and password." },
  { url: "https://login-evwi-saasfaprod1.fa.ocs.oraclecloud.com/oam/", message: "Choose \u2018Company Single Sign-On\u2019.", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://sts.virginmedia.co.uk/", message: "Select \u2018O2 UK\u2019.", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://federation.o2.com/", message: "Select \u2018Active Directory\u2019, then enter uk\\ and your LAN ID, like uk\\jsmith.", help: "Password expired? Sign in at https://virginmediao2.okta.com and change it." },
  { url: "https://virginmediao2.okta.com/oauth2/", message: "Sign in with your @virginmediao2.co.uk email address and LAN ID password.", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://login.microsoftonline.com/", message: "Sign in with your @virginmediao2.co.uk email address and LAN ID password.", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://telefonicaukebsoprod12210.opc.oracleoutsourcing.com/", message: "Sign in with your EIN or SFID (like 1030078) and your unique password.", help: "Forgot your EIN or unique password? Click \u2018Login Assistance\u2019." },
  { url: "https://gateway.o2.com/logon/", message: "Sign in with your VMO2 LAN ID and LAN ID password. For Password 2, enter the code from the RSA SecurID app.", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://msportal-nginx.prd.gaff.systems/auth/login", message: "Sign in with your MS Portal username (like msp_gg_jsmith) and your unique password." },
  { url: "https://auth.eu.portal.klarna.com/auth/", message: "Sign in with your giffgaff email address and unique password." },
  { url: "https://authn-live.adyen.com/authn/", message: "Sign in with your giffgaff email address. You\u2019ll be sent on to giffgaff Okta." },
  { url: "https://ssl.perquisite.net/RewardCentre/M/Login#/", message: "Sign in with your @virginmediao2.co.uk email address and unique password." },
  { url: "https://vmo2.rewardgateway.co.uk/Authentication/Start", message: "Sign in with your @virginmediao2.co.uk email address and unique password." }
];
