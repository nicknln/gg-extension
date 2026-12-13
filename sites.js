// Sites that get a IT tip card. Used by content.js and popup.js.
const TIP_SITES = [
  { url: "https://ggauth.okta-emea.com/oauth2/", message: "Log in with your giffgaff Okta username and password" },
  { url: "https://login-evwi-saasfaprod1.fa.ocs.oraclecloud.com/oam/", message: "Choose 'Company Single Sign-On'", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://sts.virginmedia.co.uk/", message: "Select 'O2 UK'", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://federation.o2.com/", message: "Select 'Active Directory' and enter uk\\LANID e.g. uk\\jsmith", help: "Password expired? Log in to https://virginmediao2.okta.com and update it" },
  { url: "https://virginmediao2.okta.com/oauth2/", message: "Log in with your @virginmediao2.co.uk email address and LAN ID password", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://login.microsoftonline.com/", message: "Log in with your @virginmediao2.co.uk email address and LAN ID password", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://telefonicaukebsoprod12210.opc.oracleoutsourcing.com/", message: "Log in with your EIN/SFID e.g. 1030078 and unique password", help: "Forgot your EIN or unique password? Click 'Login Assistance'" },
  { url: "https://gateway.o2.com/logon/", message: "Log in with your VMO2 LAN ID and LAN ID password. Password 2 is the output from the RSA SecurID app", help: "Need help? VMO2 IT +44 345 454 7000" },
  { url: "https://msportal-nginx.prd.gaff.systems/auth/login", message: "Log in with your MS Portal username e.g. msp_gg_jsmith and unique password" },
  { url: "https://auth.eu.portal.klarna.com/auth/", message: "Log in with your giffgaff email address and unique password" },
  { url: "https://authn-live.adyen.com/authn/", message: "Log in with your giffgaff email address and you will be redirected to giffgaff Okta" },
  { url: "https://ssl.perquisite.net/RewardCentre/M/Login#/", message: "Log in with your @virginmediao2.co.uk email address and unique password" },
  { url: "https://vmo2.rewardgateway.co.uk/Authentication/Start", message: "Log in with your @virginmediao2.co.uk email address and unique password" }
];
