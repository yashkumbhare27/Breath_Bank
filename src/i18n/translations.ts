import type { LanguageCode } from '../core/api/types';

export interface UiCopy {
  navToday: string;
  navLedger: string;
  navPlan: string;
  navVault: string;
  navYou: string;
  allowanceLabel: string;
  allowanceSimple: string;
  leftToday: string;
  overBy: string;
  savedAlready: string;
  askTeller: string;
  nextSaving: string;
  doIt: string;
  notNow: string;
  why: string;
  offlineBanner: string;
  privacyOnDevice: string;
  privacyCloud: string;
  privacyReduced: string;
  emergencyHeadline: string;
  disclaimer: string;
}

export const TRANSLATIONS: Record<LanguageCode, UiCopy> = {
  en: {
    navToday: 'Today',
    navLedger: 'Ledger',
    navPlan: 'Plan',
    navVault: 'Vault',
    navYou: 'You',
    allowanceLabel: "Today's air allowance",
    allowanceSimple: "Today's clean-air limit",
    leftToday: 'Left today',
    overBy: 'Over by',
    savedAlready: 'Saved',
    askTeller: 'Ask the Teller',
    nextSaving: 'Next saving',
    doIt: 'Do it',
    notNow: 'Not now',
    why: 'Why',
    offlineBanner: 'Offline, still protecting you',
    privacyOnDevice: 'On-device',
    privacyCloud: 'Cloud (anon)',
    privacyReduced: 'Privacy: reduced',
    emergencyHeadline: 'Saved today',
    disclaimer: 'Informational planning tool, not medical advice. The allowance is a modeling guide, not a clinical threshold.',
  },
  hi: {
    navToday: 'आज',
    navLedger: 'खाता',
    navPlan: 'योजना',
    navVault: 'मोहल्ला',
    navYou: 'आप',
    allowanceLabel: 'आज की स्वच्छ हवा सीमा',
    allowanceSimple: 'आज की साफ हवा सीमा',
    leftToday: 'आज शेष',
    overBy: 'सीमा से अधिक',
    savedAlready: 'बचत',
    askTeller: 'टेलर से पूछें',
    nextSaving: 'अगली बचत',
    doIt: 'लागू करें',
    notNow: 'अभी नहीं',
    why: 'क्यों',
    offlineBanner: 'ऑफ़लाइन, फिर भी आपकी सुरक्षा जारी है',
    privacyOnDevice: 'डिवाइस पर',
    privacyCloud: 'क्लाउड (गुमनाम)',
    privacyReduced: 'गोपनीयता: सीमित',
    emergencyHeadline: 'आज की बचत',
    disclaimer: 'यह केवल योजना बनाने की जानकारी है, चिकित्सा सलाह नहीं।',
  },
  mr: {
    navToday: 'आज',
    navLedger: 'नोंदवही',
    navPlan: 'नियोजन',
    navVault: 'वस्ती',
    navYou: 'तुम्ही',
    allowanceLabel: 'आजची स्वच्छ हवा मर्यादा',
    allowanceSimple: 'आजची मोकळी हवा मर्यादा',
    leftToday: 'आज शिल्लक',
    overBy: 'मर्यादेपेक्षा जास्त',
    savedAlready: 'बचत',
    askTeller: 'टेलरला विचारा',
    nextSaving: 'पुढील बचत',
    doIt: 'करून पहा',
    notNow: 'आत्ता नको',
    why: 'का',
    offlineBanner: 'ऑफलाइन, तरीही तुमचे संरक्षण सुरू आहे',
    privacyOnDevice: 'डिव्हाइसवर',
    privacyCloud: 'क्लाउड (निनावी)',
    privacyReduced: 'गोपनीयता: मर्यादित',
    emergencyHeadline: 'आजची बचत',
    disclaimer: 'ही केवळ नियोजनासाठी माहिती आहे, वैद्यकीय सल्ला नाही.',
  },
};
