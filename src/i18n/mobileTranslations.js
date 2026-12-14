// Strings that only the mobile app shows (a phone has no sidebar, so e.g. a
// "More" tab exists here and not on the web). translations.js stays a
// byte-identical copy of the web file so it can be re-synced by copying; these
// keys are merged on top of it in LanguageContext. Same 7 languages.
//
// Keep keys under the `mobile.` prefix so they never collide with web keys.
// Each Builder area keeps its own strings in ./mobile/<area>.js.
import dashboard from './mobile/dashboard.js'
import partners from './mobile/partners.js'
import projects from './mobile/projects.js'
import billing from './mobile/billing.js'
import account from './mobile/account.js'
import soon from './mobile/soon.js'
import house3d from './mobile/house3d.js'
import photo from './mobile/photo.js'
import whatsapp from './mobile/whatsapp.js'
import profileForm from './mobile/profileForm.js'
import equipment from './mobile/equipment.js'
import labour from './mobile/labour.js'
import webSync from './mobile/webSync.js'
import propertyWeb from './mobile/propertyWeb.js'

const CORE = {
  en: {
    'mobile.property.call': 'Call',
    'mobile.tab.more': 'More',
    'mobile.update.title': 'Update available',
    'mobile.update.message': 'A new version of Crew&Build ({version}) is available on the App Store with the latest features and fixes.',
    'mobile.update.update': 'Update',
    'mobile.update.later': 'Later',
    'mobile.propertyForm.cameraDeniedBody': 'Allow camera access for Crew&Build in your phone settings to take a photo.',
    'mobile.propertyForm.photos': 'Photos & video',
    'mobile.propertyForm.basics': 'Basic details',
    'mobile.propertyForm.location': 'Location',
    'mobile.propertyForm.price': 'Price',
    'mobile.propertyForm.details': 'Property details',
    'mobile.propertyForm.project': 'Linked project',
    'mobile.propertyForm.addPhotos': 'Add photos',
    'mobile.propertyForm.removeHint': 'Tap ✕ on a photo to remove it.',
    'mobile.logout.title': 'Log out?',
    'mobile.logout.message': 'You will need to sign in again with your mobile number to use Crew&Build.',
    'mobile.logout.confirm': 'Log out',
  },
  ar: {
    'mobile.property.call': 'اتصال',
    'mobile.tab.more': 'المزيد',
    'mobile.update.title': 'يتوفر تحديث',
    'mobile.update.message': 'يتوفر إصدار جديد من Crew&Build ({version}) على App Store مع أحدث الميزات والإصلاحات.',
    'mobile.update.update': 'تحديث',
    'mobile.update.later': 'لاحقًا',
    'mobile.propertyForm.cameraDeniedBody': 'اسمح لتطبيق Crew&Build باستخدام الكاميرا من إعدادات هاتفك لالتقاط صورة.',
    'mobile.propertyForm.photos': 'الصور والفيديو',
    'mobile.propertyForm.basics': 'التفاصيل الأساسية',
    'mobile.propertyForm.location': 'الموقع',
    'mobile.propertyForm.price': 'السعر',
    'mobile.propertyForm.details': 'تفاصيل العقار',
    'mobile.propertyForm.project': 'المشروع المرتبط',
    'mobile.propertyForm.addPhotos': 'إضافة صور',
    'mobile.propertyForm.removeHint': 'اضغط ✕ على الصورة لإزالتها.',
    'mobile.logout.title': 'تسجيل الخروج؟',
    'mobile.logout.message': 'ستحتاج إلى تسجيل الدخول مرة أخرى برقم هاتفك المحمول لاستخدام Crew&Build.',
    'mobile.logout.confirm': 'تسجيل الخروج',
  },
  te: {
    'mobile.property.call': 'కాల్ చేయండి',
    'mobile.tab.more': 'మరిన్ని',
    'mobile.update.title': 'అప్‌డేట్ అందుబాటులో ఉంది',
    'mobile.update.message': 'Crew&Build కొత్త వెర్షన్ ({version}) తాజా ఫీచర్లు మరియు సవరణలతో App Storeలో అందుబాటులో ఉంది.',
    'mobile.update.update': 'అప్‌డేట్ చేయండి',
    'mobile.update.later': 'తర్వాత',
    'mobile.propertyForm.cameraDeniedBody': 'ఫోటో తీయడానికి ఫోన్ సెట్టింగ్స్‌లో Crew&Build కి కెమెరా అనుమతి ఇవ్వండి.',
    'mobile.propertyForm.photos': 'ఫోటోలు & వీడియో',
    'mobile.propertyForm.basics': 'ప్రాథమిక వివరాలు',
    'mobile.propertyForm.location': 'స్థానం',
    'mobile.propertyForm.price': 'ధర',
    'mobile.propertyForm.details': 'ఆస్తి వివరాలు',
    'mobile.propertyForm.project': 'లింక్ చేసిన ప్రాజెక్ట్',
    'mobile.propertyForm.addPhotos': 'ఫోటోలు జోడించండి',
    'mobile.propertyForm.removeHint': 'తొలగించడానికి ఫోటోపై ✕ నొక్కండి.',
    'mobile.logout.title': 'లాగ్ అవుట్ చేయాలా?',
    'mobile.logout.message': 'Crew&Buildను మళ్ళీ ఉపయోగించడానికి మీ మొబైల్ నంబర్‌తో మళ్ళీ సైన్ ఇన్ చేయాలి.',
    'mobile.logout.confirm': 'లాగ్ అవుట్',
  },
  hi: {
    'mobile.property.call': 'कॉल करें',
    'mobile.tab.more': 'और',
    'mobile.update.title': 'अपडेट उपलब्ध है',
    'mobile.update.message': 'Crew&Build का नया वर्शन ({version}) नई सुविधाओं और सुधारों के साथ App Store पर उपलब्ध है।',
    'mobile.update.update': 'अपडेट करें',
    'mobile.update.later': 'बाद में',
    'mobile.propertyForm.cameraDeniedBody': 'फ़ोटो लेने के लिए अपने फ़ोन की सेटिंग में Crew&Build को कैमरा की अनुमति दें।',
    'mobile.propertyForm.photos': 'फ़ोटो और वीडियो',
    'mobile.propertyForm.basics': 'मूल विवरण',
    'mobile.propertyForm.location': 'स्थान',
    'mobile.propertyForm.price': 'कीमत',
    'mobile.propertyForm.details': 'संपत्ति का विवरण',
    'mobile.propertyForm.project': 'जुड़ा हुआ प्रोजेक्ट',
    'mobile.propertyForm.addPhotos': 'फ़ोटो जोड़ें',
    'mobile.propertyForm.removeHint': 'हटाने के लिए फ़ोटो पर ✕ दबाएँ।',
    'mobile.logout.title': 'लॉग आउट करें?',
    'mobile.logout.message': 'Crew&Build का उपयोग करने के लिए आपको अपने मोबाइल नंबर से फिर से साइन इन करना होगा।',
    'mobile.logout.confirm': 'लॉग आउट',
  },
  ta: {
    'mobile.property.call': 'அழைக்கவும்',
    'mobile.tab.more': 'மேலும்',
    'mobile.update.title': 'புதுப்பிப்பு கிடைக்கிறது',
    'mobile.update.message': 'Crew&Build இன் புதிய பதிப்பு ({version}) புதிய அம்சங்கள் மற்றும் திருத்தங்களுடன் App Store இல் கிடைக்கிறது.',
    'mobile.update.update': 'புதுப்பி',
    'mobile.update.later': 'பின்னர்',
    'mobile.propertyForm.cameraDeniedBody': 'புகைப்படம் எடுக்க உங்கள் தொலைபேசி அமைப்புகளில் Crew&Build க்கு கேமரா அனுமதி வழங்கவும்.',
    'mobile.propertyForm.photos': 'புகைப்படங்கள் & வீடியோ',
    'mobile.propertyForm.basics': 'அடிப்படை விவரங்கள்',
    'mobile.propertyForm.location': 'இடம்',
    'mobile.propertyForm.price': 'விலை',
    'mobile.propertyForm.details': 'சொத்து விவரங்கள்',
    'mobile.propertyForm.project': 'இணைக்கப்பட்ட திட்டம்',
    'mobile.propertyForm.addPhotos': 'புகைப்படங்களைச் சேர்',
    'mobile.propertyForm.removeHint': 'நீக்க புகைப்படத்தில் ✕ ஐத் தட்டவும்.',
    'mobile.logout.title': 'வெளியேறவா?',
    'mobile.logout.message': 'Crew&Build-ஐப் பயன்படுத்த உங்கள் மொபைல் எண்ணுடன் மீண்டும் உள்நுழைய வேண்டும்.',
    'mobile.logout.confirm': 'வெளியேறு',
  },
  kn: {
    'mobile.property.call': 'ಕರೆ ಮಾಡಿ',
    'mobile.tab.more': 'ಇನ್ನಷ್ಟು',
    'mobile.update.title': 'ಅಪ್‌ಡೇಟ್ ಲಭ್ಯವಿದೆ',
    'mobile.update.message': 'Crew&Build ನ ಹೊಸ ಆವೃತ್ತಿ ({version}) ಹೊಸ ವೈಶಿಷ್ಟ್ಯಗಳು ಮತ್ತು ಸರಿಪಡಿಸುವಿಕೆಗಳೊಂದಿಗೆ App Store ನಲ್ಲಿ ಲಭ್ಯವಿದೆ.',
    'mobile.update.update': 'ಅಪ್‌ಡೇಟ್ ಮಾಡಿ',
    'mobile.update.later': 'ನಂತರ',
    'mobile.propertyForm.cameraDeniedBody': 'ಫೋಟೋ ತೆಗೆಯಲು ನಿಮ್ಮ ಫೋನ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ Crew&Build ಗೆ ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ನೀಡಿ.',
    'mobile.propertyForm.photos': 'ಫೋಟೋಗಳು & ವೀಡಿಯೊ',
    'mobile.propertyForm.basics': 'ಮೂಲ ವಿವರಗಳು',
    'mobile.propertyForm.location': 'ಸ್ಥಳ',
    'mobile.propertyForm.price': 'ಬೆಲೆ',
    'mobile.propertyForm.details': 'ಆಸ್ತಿ ವಿವರಗಳು',
    'mobile.propertyForm.project': 'ಲಿಂಕ್ ಮಾಡಿದ ಪ್ರಾಜೆಕ್ಟ್',
    'mobile.propertyForm.addPhotos': 'ಫೋಟೋಗಳನ್ನು ಸೇರಿಸಿ',
    'mobile.propertyForm.removeHint': 'ತೆಗೆದುಹಾಕಲು ಫೋಟೋದ ಮೇಲಿನ ✕ ಒತ್ತಿ.',
    'mobile.logout.title': 'ಲಾಗ್ ಔಟ್ ಮಾಡಬೇಕೇ?',
    'mobile.logout.message': 'Crew&Build ಬಳಸಲು ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯೊಂದಿಗೆ ಮತ್ತೆ ಸೈನ್ ಇನ್ ಮಾಡಬೇಕಾಗುತ್ತದೆ.',
    'mobile.logout.confirm': 'ಲಾಗ್ ಔಟ್',
  },
  ml: {
    'mobile.property.call': 'വിളിക്കുക',
    'mobile.tab.more': 'കൂടുതൽ',
    'mobile.update.title': 'അപ്‌ഡേറ്റ് ലഭ്യമാണ്',
    'mobile.update.message': 'Crew&Build-ന്റെ പുതിയ പതിപ്പ് ({version}) പുതിയ സവിശേഷതകളും പരിഹാരങ്ങളുമായി App Store-ൽ ലഭ്യമാണ്.',
    'mobile.update.update': 'അപ്‌ഡേറ്റ് ചെയ്യുക',
    'mobile.update.later': 'പിന്നീട്',
    'mobile.propertyForm.cameraDeniedBody': 'ഫോട്ടോ എടുക്കാൻ നിങ്ങളുടെ ഫോൺ ക്രമീകരണങ്ങളിൽ Crew&Build-ന് ക്യാമറ അനുമതി നൽകുക.',
    'mobile.propertyForm.photos': 'ഫോട്ടോകളും വീഡിയോയും',
    'mobile.propertyForm.basics': 'അടിസ്ഥാന വിവരങ്ങൾ',
    'mobile.propertyForm.location': 'സ്ഥലം',
    'mobile.propertyForm.price': 'വില',
    'mobile.propertyForm.details': 'പ്രോപ്പർട്ടി വിവരങ്ങൾ',
    'mobile.propertyForm.project': 'ബന്ധിപ്പിച്ച പ്രോജക്റ്റ്',
    'mobile.propertyForm.addPhotos': 'ഫോട്ടോകൾ ചേർക്കുക',
    'mobile.propertyForm.removeHint': 'നീക്കം ചെയ്യാൻ ഫോട്ടോയിലെ ✕ അമർത്തുക.',
    'mobile.logout.title': 'ലോഗൗട്ട് ചെയ്യണോ?',
    'mobile.logout.message': 'Crew&Build ഉപയോഗിക്കാൻ നിങ്ങളുടെ മൊബൈൽ നമ്പർ ഉപയോഗിച്ച് വീണ്ടും സൈൻ ഇൻ ചെയ്യണം.',
    'mobile.logout.confirm': 'ലോഗൗട്ട്',
  },
}

const PARTS = [dashboard, partners, projects, billing, account, soon, house3d, photo, whatsapp, profileForm, equipment, labour, webSync, propertyWeb]
export const MOBILE_TRANSLATIONS = Object.fromEntries(
  Object.entries(CORE).map(([code, table]) => [code, Object.assign({}, table, ...PARTS.map((part) => part[code] || {}))]),
)
