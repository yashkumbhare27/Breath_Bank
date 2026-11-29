import type {
  AirSnapshot,
  ExplanationMode,
  HouseholdProfile,
  LanguageCode,
  LedgerEntry,
  MemberProfile,
  OutboxDraft,
  PrivacyLogEntry,
  WhyPayload,
} from '../api/types';
import { computeAqiFromPm25 } from '../air/aqi';
import { buildOutlookFromSnapshot } from '../air/outlook';
import { computeMemberTodaySummary, DEFAULT_PLAN_BLOCKS } from '../budget/ledgerMath';
import { allowListPayload } from '../privacy/redact';
import { detectSevereSymptoms, MEDICAL_EMERGENCY_NOTICE, verifyReplyNumbers } from './guardrails';
import { runOnDevicePrompt } from './onDevice';

export interface TellerAskInput {
  question: string;
  member: MemberProfile;
  household: HouseholdProfile;
  snapshot: AirSnapshot | null;
  storedEntries: LedgerEntry[];
  language: LanguageCode;
  explanationMode: ExplanationMode;
  cloudAiConsent: boolean;
  offline: boolean;
  purifierOn: boolean;
  maskType: 'none' | 'surgical' | 'n95';
  workFromHome: boolean;
  signal?: AbortSignal;
  recordPrivacyLog?: (entry: Omit<PrivacyLogEntry, 'id' | 'timestamp'>) => void;
}

export interface TellerAskResult {
  text: string;
  routeLabel: 'On-device' | 'Cloud (anonymized)' | 'Rules engine (reduced mode)';
  citations: { label: string; value: string; why?: WhyPayload }[];
  emergencyNotice: boolean;
  suggestedDraft?: Omit<OutboxDraft, 'id' | 'createdAt' | 'status'>;
}

function pickLocalizedText(language: TellerAskInput['language'], texts: { hi: string; mr: string; en: string }): string {
  if (language === 'hi') return texts.hi;
  if (language === 'mr') return texts.mr;
  return texts.en;
}

function buildReducedModeReply(
  input: TellerAskInput,
  summary: ReturnType<typeof computeMemberTodaySummary>
): TellerAskResult {
  const { question, member, snapshot, language, explanationMode } = input;
  const q = question.toLowerCase();
  const emergencyNotice = detectSevereSymptoms(question);

  if (!snapshot) {
    return {
      text: `${member.name}'s daily clean-air allowance is ${summary.allowanceUg} ug. Live air data for ${input.household.neighborhood} is not loaded yet — fetch live air data on Today or connect to the internet to answer timing and exposure questions.`,
      routeLabel: 'Rules engine (reduced mode)',
      citations: [{ label: 'Allowance', value: `${summary.allowanceUg} ug`, why: summary.allowanceWhy }],
      emergencyNotice,
    };
  }

  const outlook = buildOutlookFromSnapshot(snapshot)!;
  const aqi = computeAqiFromPm25(snapshot.current.pm25);

  const citations: { label: string; value: string; why?: WhyPayload }[] = [
    { label: 'Allowance', value: `${summary.allowanceUg} ug`, why: summary.allowanceWhy },
    { label: 'PM2.5', value: `${snapshot.current.pm25} ug/m3` },
    { label: 'US AQI', value: `${aqi.usAqi}` },
    { label: 'Used so far', value: `${summary.usedSoFarUg} ug` },
    { label: 'Saved today', value: `${summary.savedUg} ug` },
  ];

  if (q.includes('plant')) {
    return {
      text: pickLocalizedText(language, {
        hi: `पौधे घर को सुंदर बनाते हैं, लेकिन कमरे की PM2.5 (${snapshot.current.pm25} ug/m3) कम करने में उनका असर बहुत कम होता है। असल राहत के लिए HEPA प्यूरिफायर या बॉक्स-फैन फिल्टर बेहतर काम करते हैं।`,
        mr: `घरगुती रोपे छान दिसतात, पण खोलीतील PM2.5 (${snapshot.current.pm25} ug/m3) कमी करण्यावर त्यांचा परिणाम नगण्य असतो. खऱ्या स्वच्छ हवेसाठी HEPA प्युरिफायर किंवा बॉक्स-फॅन फिल्टर अधिक उपयुक्त ठरतो.`,
        en: `Houseplants are calming, but real-room studies show they remove negligible PM2.5 at ${snapshot.current.pm25} ug/m3. Running a HEPA purifier or MERV-13 box-fan filter gives measurable reduction.`,
      }),
      routeLabel: 'Rules engine (reduced mode)',
      citations,
      emergencyNotice,
    };
  }

  if (q.includes('school') || q.includes('draft') || q.includes('notice') || q.includes('note')) {
    const todayStr = new Date().toLocaleDateString();
    const senderLabel = input.household.societyName || `${input.household.neighborhood} Resident`;
    const draftBody = `Date: ${todayStr}\n\nDear Principal / Coordinator,\n\nIn ${input.household.neighborhood}, current live readings show US AQI ${aqi.usAqi} (PM2.5 ${snapshot.current.pm25} ug/m3). For sensitive household members including ${member.name}, we kindly request shifting outdoor assembly and sports out of the ${outlook.worstWindow.start}–${outlook.worstWindow.end} peak into ${outlook.bestWindow.start}–${outlook.bestWindow.end}, and asking pickup vehicles to turn off idling engines.\n\nWarm regards,\n${senderLabel}`;
    return {
      text: pickLocalizedText(language, {
        hi: `मैंने स्कूल के लिए एक नोट तैयार किया है जिसमें ${outlook.worstWindow.start}–${outlook.worstWindow.end} के बजाय ${outlook.bestWindow.start}–${outlook.bestWindow.end} में आउटडोर गतिविधि रखने का सुझाव है।`,
        mr: `मी शाळेसाठी एक विनंती पत्र तयार केले आहे ज्यात ${outlook.worstWindow.start}–${outlook.worstWindow.end} ऐवजी ${outlook.bestWindow.start}–${outlook.bestWindow.end} या स्वच्छ वेळेत मैदानी खेळ घेण्याची सूचना आहे.`,
        en: `I drafted a school note for ${input.household.neighborhood} using live AQI ${aqi.usAqi} (PM2.5 ${snapshot.current.pm25} ug/m3), recommending moving outdoor play from ${outlook.worstWindow.start}–${outlook.worstWindow.end} into ${outlook.bestWindow.start}–${outlook.bestWindow.end}. Review it in Outbox.`,
      }),
      routeLabel: 'Rules engine (reduced mode)',
      citations,
      emergencyNotice,
      suggestedDraft: {
        kind: 'school_note',
        title: `Outdoor schedule note (${aqi.usAqi} AQI · ${todayStr})`,
        recipient: 'School Coordinator',
        body: draftBody,
      },
    };
  }

  const topReco = summary.nextSaving;
  if (explanationMode === 'child_story') {
    return {
      text: `Breeze checked the sky in ${input.household.neighborhood}: the air index is ${aqi.usAqi} (${snapshot.current.pm25} ug/m3). ${member.name}'s daily clean-air jar is ${summary.allowanceUg} ug, with ${summary.usedSoFarUg} ug estimated used so far. The cleanest window today is ${outlook.bestWindow.start} to ${outlook.bestWindow.end}.`,
      routeLabel: 'Rules engine (reduced mode)',
      citations,
      emergencyNotice: detectSevereSymptoms(question),
    };
  }

  if (explanationMode === 'grandparent') {
    return {
      text: `Today's air index in ${input.household.neighborhood} is ${aqi.usAqi}. Keep windows shut during ${outlook.worstWindow.start}–${outlook.worstWindow.end} and ventilate around ${outlook.bestWindow.start}–${outlook.bestWindow.end}. ${topReco ? topReco.title : 'Stay indoors during haze peak'} (+${topReco?.savedUg ?? 0} ug potential saving for ${member.name}).`,
      routeLabel: 'Rules engine (reduced mode)',
      citations,
      emergencyNotice: detectSevereSymptoms(question),
    };
  }

  if (language === 'hi') {
    return {
      text: `${input.household.neighborhood} में अभी AQI ${aqi.usAqi} (PM2.5: ${snapshot.current.pm25} ug/m3) है। ${member.name} का दैनिक बजट ${summary.allowanceUg} ug है, अब तक अनुमानित उपयोग ${summary.usedSoFarUg} ug और दर्ज बचत ${summary.savedUg} ug है। सबसे साफ समय ${outlook.bestWindow.start}–${outlook.bestWindow.end} है।`,
      routeLabel: 'Rules engine (reduced mode)',
      citations,
      emergencyNotice: detectSevereSymptoms(question),
    };
  }

  if (language === 'mr') {
    return {
      text: `${input.household.neighborhood} मध्ये सध्या AQI ${aqi.usAqi} (PM2.5: ${snapshot.current.pm25} ug/m3) आहे. ${member.name} चे आजचे बजेट ${summary.allowanceUg} ug आहे, आत्तापर्यंत अंदाजे वापर ${summary.usedSoFarUg} ug आणि नोंदलेली बचत ${summary.savedUg} ug आहे. सर्वात स्वच्छ वेळ ${outlook.bestWindow.start}–${outlook.bestWindow.end} आहे.`,
      routeLabel: 'Rules engine (reduced mode)',
      citations,
      emergencyNotice: detectSevereSymptoms(question),
    };
  }

  const balanceSentence = summary.isOver
    ? `${member.name} is over today's ${summary.allowanceUg} ug allowance by ${Math.abs(summary.balanceUg)} ug (${summary.usedSoFarUg} ug estimated used so far, ${summary.savedUg} ug logged saved).`
    : `${member.name} has ${summary.balanceUg} ug remaining out of a ${summary.allowanceUg} ug daily allowance (${summary.usedSoFarUg} ug estimated used so far, ${summary.savedUg} ug logged saved).`;

  const recoSuffix = topReco ? ` Suggested next action: ${topReco.title} (+${topReco.savedUg} ug).` : '';

  return {
    text: `${balanceSentence} Live PM2.5 is ${snapshot.current.pm25} ug/m3 (US AQI ${aqi.usAqi}). Cleanest window: ${outlook.bestWindow.start}–${outlook.bestWindow.end}.${recoSuffix}`,
    routeLabel: 'Rules engine (reduced mode)',
    citations,
    emergencyNotice: detectSevereSymptoms(question),
  };
}

async function tryCloudTeller(params: {
  input: TellerAskInput;
  summary: ReturnType<typeof computeMemberTodaySummary>;
  aqiUs: number;
  outlook: NonNullable<ReturnType<typeof buildOutlookFromSnapshot>>;
  allowedNumbers: number[];
  citations: TellerAskResult['citations'];
  emergencyNotice: boolean;
}): Promise<TellerAskResult | null> {
  const { input, summary, aqiUs, outlook, allowedNumbers, citations, emergencyNotice } = params;
  if (!input.cloudAiConsent || input.offline || !input.snapshot) return null;

  const anonymizedContext = allowListPayload(
    {
      cell: input.household.h3Cell,
      usAqi: aqiUs,
      pm25: input.snapshot.current.pm25,
      allowanceUg: summary.allowanceUg,
      usedUg: summary.usedSoFarUg,
      savedUg: summary.savedUg,
      balanceUg: summary.balanceUg,
      cleanestWindow: `${outlook.bestWindow.start}-${outlook.bestWindow.end}`,
      peakWindow: `${outlook.worstWindow.start}-${outlook.worstWindow.end}`,
      topRecommendation: summary.nextSaving?.title ?? '',
      topSavingUg: summary.nextSaving?.savedUg ?? 0,
    },
    [
      'cell',
      'usAqi',
      'pm25',
      'allowanceUg',
      'usedUg',
      'savedUg',
      'balanceUg',
      'cleanestWindow',
      'peakWindow',
      'topRecommendation',
      'topSavingUg',
    ]
  );

  input.recordPrivacyLog?.({
    destination: '/api/ai/teller',
    purpose: 'Teller Q&A (anonymized budget & air summary)',
    payloadPreview: JSON.stringify(anonymizedContext),
    route: 'cloud-ai-anon',
    personalFieldsLeaked: 0,
  });

  try {
    const res = await fetch('/api/ai/teller', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      ...(input.signal ? { signal: input.signal } : {}),
      body: JSON.stringify({
        question: input.question,
        language: input.language,
        explanationMode: input.explanationMode,
        anonymizedContext,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: string };
    const text = data.text?.trim();
    if (!text) return null;
    const check = verifyReplyNumbers(text, allowedNumbers);
    if (!check.safe) return null;
    return {
      text: emergencyNotice ? `${text}\n\n${MEDICAL_EMERGENCY_NOTICE}` : text,
      routeLabel: 'Cloud (anonymized)',
      citations,
      emergencyNotice,
    };
  } catch {
    return null;
  }
}

export async function askTeller(input: TellerAskInput): Promise<TellerAskResult> {
  const summary = computeMemberTodaySummary({
    member: input.member,
    household: input.household,
    snapshot: input.snapshot,
    storedEntries: input.storedEntries,
    blocks: DEFAULT_PLAN_BLOCKS,
    purifierOn: input.purifierOn,
    maskType: input.maskType,
    workFromHome: input.workFromHome,
  });

  const emergencyNotice = detectSevereSymptoms(input.question);

  if (!input.snapshot) {
    const res = buildReducedModeReply(input, summary);
    return {
      ...res,
      text: emergencyNotice ? `${res.text}\n\n${MEDICAL_EMERGENCY_NOTICE}` : res.text,
    };
  }

  const outlook = buildOutlookFromSnapshot(input.snapshot)!;
  const aqi = computeAqiFromPm25(input.snapshot.current.pm25);

  const allowedNumbers = [
    summary.allowanceUg,
    summary.usedSoFarUg,
    summary.projectedDayUg,
    summary.savedUg,
    Math.abs(summary.balanceUg),
    summary.savedPct,
    input.snapshot.current.pm25,
    input.snapshot.current.pm10,
    input.snapshot.current.no2,
    input.snapshot.current.o3,
    aqi.usAqi,
    outlook.bestWindow.pm25,
    outlook.worstWindow.pm25,
    summary.nextSaving?.savedUg ?? 0,
  ];

  const citations = [
    { label: 'Allowance', value: `${summary.allowanceUg} ug`, why: summary.allowanceWhy },
    { label: 'PM2.5', value: `${input.snapshot.current.pm25} ug/m3` },
    { label: 'US AQI', value: `${aqi.usAqi}` },
    { label: 'Used so far', value: `${summary.usedSoFarUg} ug` },
    { label: 'Saved today', value: `${summary.savedUg} ug` },
  ];

  const systemPrompt = `You are BreathBank Teller. Never invent numbers; only cite numbers provided in context. Not medical advice. Language: ${input.language}. Mode: ${input.explanationMode}.`;
  const contextPrompt = `Member: ${input.member.name} (${input.member.ageYears}y, ${input.member.conditions.join(', ') || 'no listed sensitivities'}). Neighborhood: ${input.household.neighborhood}. Allowance: ${summary.allowanceUg} ug, Estimated used so far: ${summary.usedSoFarUg} ug, Logged saved: ${summary.savedUg} ug, Remaining: ${summary.balanceUg} ug. Live PM2.5: ${input.snapshot.current.pm25} ug/m3, AQI: ${aqi.usAqi}. Cleanest window: ${outlook.bestWindow.start}-${outlook.bestWindow.end} (${outlook.bestWindow.pm25} ug/m3). Peak window: ${outlook.worstWindow.start}-${outlook.worstWindow.end} (${outlook.worstWindow.pm25} ug/m3). Next suggestion: ${summary.nextSaving?.title ?? 'none'} (+${summary.nextSaving?.savedUg ?? 0} ug). Question: ${input.question}`;

  // 1. Try On-Device Chrome Built-in AI
  const onDeviceText = await runOnDevicePrompt(systemPrompt, contextPrompt, input.signal);
  if (onDeviceText) {
    const check = verifyReplyNumbers(onDeviceText, allowedNumbers);
    if (check.safe) {
      input.recordPrivacyLog?.({
        destination: 'Chrome Built-in AI (On-Device)',
        purpose: 'On-device Teller prompt',
        payloadPreview: '{"scope":"local-only"}',
        route: 'on-device',
        personalFieldsLeaked: 0,
      });
      return {
        text: emergencyNotice ? `${onDeviceText}\n\n${MEDICAL_EMERGENCY_NOTICE}` : onDeviceText,
        routeLabel: 'On-device',
        citations,
        emergencyNotice,
      };
    }
  }

  // 2. Try Cloud Anonymized Server Endpoint (/api/ai/teller) if consented and online
  const cloudReply = await tryCloudTeller({
    input,
    summary,
    aqiUs: aqi.usAqi,
    outlook,
    allowedNumbers,
    citations,
    emergencyNotice,
  });
  if (cloudReply) return cloudReply;

  // 3. Reduced Mode Rules Engine Fallback
  const fallback = buildReducedModeReply(input, summary);
  return {
    ...fallback,
    text: emergencyNotice ? `${fallback.text}\n\n${MEDICAL_EMERGENCY_NOTICE}` : fallback.text,
  };
}
