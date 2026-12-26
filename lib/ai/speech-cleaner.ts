/**
 * Natural Conversational Speech Formatter for Maya AI Voice (Hindi, English, Rajasthani)
 *
 * Rules:
 * - Direct, concise, to the point (no long speeches, no repetitive honorifics).
 * - Avoids repetitive "खम्मा घणी" on every turn.
 * - Prevents duplicate words (e.g. "12:00 बजे बजे" -> "12:00 बजे", "सा सा" -> "सा").
 * - Formats times into clean spoken language.
 * - Leaves out URLs, clinic street addresses, and fee breakdowns from voice playback.
 */

function formatTimeForSpeech(timeStr: string, isHindi: boolean): string {
  if (!timeStr) return '';
  // Strip existing 'बजे' or 'रो/का' to prevent duplicate 'बजे बजे'
  const cleanedTime = timeStr.replace(/\s*(?:बजे|baje)(?:\s*(?:का|रो))?/gi, '').trim();
  const match = cleanedTime.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return cleanedTime;

  const hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const modifier = (match[3] || '').toUpperCase();

  if (isHindi) {
    let period = '';
    if (modifier === 'AM' || (!modifier && hours >= 8 && hours < 12)) {
      period = 'सुबह';
    } else if (hours >= 12 && hours < 16) {
      period = 'दोपहर';
    } else if (hours >= 16 || modifier === 'PM') {
      period = 'शाम';
    }

    const minStr = minutes > 0 ? `:${minutes < 10 ? '0' + minutes : minutes}` : '';
    const prefix = period ? `${period} ` : '';
    return `${prefix}${hours}${minStr} बजे`;
  }

  // English
  const minStr = minutes > 0 ? `:${minutes < 10 ? '0' + minutes : minutes}` : '';
  const modStr = modifier ? ` ${modifier}` : '';
  return `${hours}${minStr}${modStr}`;
}

export function prepareConversationalSpeech(text: string): string {
  if (!text) return '';

  let spoken = text;

  // Language detection (supports Devanagari, Hinglish, Rajasthani, and English)
  const isRajasthani = /खम्मा|घणी|म्हाने|आपरो|काल्ह|व्हे|सा'ब|पक्को|चावो|कांई|पधार|टेम/i.test(spoken);
  const isDevanagari = /[\u0900-\u097F]/.test(spoken);
  const isHinglish = /\b(namaste|hai|hain|karna|chahiye|naam|kripya|bataiye|kal|subah|shaam|mujhe|aapki|aapka|aap|kya|hui|dard|pet|baje|haan|nahi|theek|ji|mein|se|ke|ko|ka|ki|maafi|chahti|hoon|gayi|slot|chahengi)\b/i.test(
    spoken
  );
  const isHindi = isDevanagari || isHinglish;

  // Match genuine confirmation ONLY (never match "fully booked" or "already booked")
  const isNegativeBooked = /fully booked|already booked|pehle hi.*book|not available|koi.*slot available nahi/i.test(
    spoken
  );
  const isConfirmed =
    !isNegativeBooked &&
    /successfully book|appointment.*confirm|is confirmed|बुक हो गई|बुक हो गया|पक्को व्हे गयो|सफलतापूर्वक/i.test(
      spoken
    );

  // 1. If this is an appointment confirmation, speak ONLY the essential 1-sentence confirmation:
  if (isConfirmed) {
    const timeMatch = spoken.match(/(\d{1,2}(?::\d{2})?\s*(?:AM|PM|बजे|बजे रो|बजे का)?)/i);
    const rawTime = timeMatch ? timeMatch[0].replace(/\s*(?:का|रो)$/, '') : '';
    const spokenTime = formatTimeForSpeech(rawTime, isDevanagari);
    const isTomorrow = /काल्ह|कल|\bkal\b|tomorrow/i.test(spoken);

    if (isRajasthani) {
      const dateText = isTomorrow ? 'काल्ह' : '';
      const whenText = [dateText, spokenTime].filter(Boolean).join(' ');
      return `आपरो अपॉइंटमेंट ${whenText ? whenText + ' ' : ''}डॉक्टर प्रिया शर्मा साथे पक्को व्हे गयो है सा।`;
    } else if (isHindi) {
      const dateText = isTomorrow ? 'कल' : '';
      const whenText = [dateText, spokenTime].filter(Boolean).join(' ');
      return `Aapka appointment ${whenText ? whenText + ' ' : ''}Doctor Priya Sharma ke saath confirm ho gaya hai. Poori details screen par hain.`;
    } else {
      const dateText = isTomorrow ? 'tomorrow' : '';
      const whenText = [dateText, spokenTime ? 'at ' + spokenTime : ''].filter(Boolean).join(' ');
      return `Your appointment ${whenText ? whenText + ' ' : ''}with Doctor Priya Sharma is confirmed. Details are on your screen.`;
    }
  }

  // 1b. If the reply is listing multiple time slots, summarize instead of reading every slot aloud
  const timeMatches = spoken.match(/\b\d{1,2}:\d{2}\s*(?:AM|PM)\b/gi) || [];
  if (timeMatches.length >= 3) {
    const firstSlot = timeMatches[0];
    const lastSlot = timeMatches[Math.min(timeMatches.length - 1, 7)];
    return isHindi
      ? `${firstSlot} se ${lastSlot} tak slots available hain. Aap kaun sa time aur visit type rakhna chahenge?`
      : `Slots are available from ${firstSlot} to ${lastSlot}. Which time and visit type would you prefer?`;
  }

  // 2. Drop bullet-point detail lines (e.g. "- **Patient Name:** ...") so only main points are spoken
  spoken = spoken
    .split(/\r?\n/)
    .filter((line) => !/^\s*[-•*]\s*\*?\*?(Patient|Doctor|Date|Visit|Location|Reason|Consultation|Booking)/i.test(line))
    .join('\n');

  // 3. Strip URLs and emojis
  spoken = spoken.replace(/https?:\/\/\S+/g, '');
  spoken = spoken.replace(/[\p{Extended_Pictographic}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}]/gu, '');

  // 4. Strip redundant clinic branding and metadata
  spoken = spoken.replace(/CareSync(?:\s+Health(?:\s+&\s+Telehealth)?(?:\s+Clinic)?)?\s*में/gi, 'क्लिनिक में');
  spoken = spoken.replace(/CareSync(?:\s+Health(?:\s+&\s+Telehealth)?(?:\s+Clinic)?)?/gi, '');
  spoken = spoken.replace(/\(\d{1,2}\s+[^\)]+\)/g, '');
  spoken = spoken.replace(/\(\d{4}-\d{2}-\d{2}\)/g, '');
  spoken = spoken.replace(/\(Cardiology & General Medicine\)/gi, '');

  // 5. Strip fee, address, and delivery metadata
  spoken = spoken.replace(/fees?[:\s]*₹?\s*\d+/gi, '');
  spoken = spoken.replace(/परामर्श शुल्क[:\s]*₹?\s*\d+[^।\.\n]*/gi, '');
  spoken = spoken.replace(/फीस[:\s]*₹?\s*\d+[^।\.\n]*/gi, '');
  spoken = spoken.replace(/Suite\s*204[^,\n]*,[^,\n]*,?[^,\n]*/gi, '');
  spoken = spoken.replace(/गूगल मीट लिंक[^।\.\n]*/gi, '');
  spoken = spoken.replace(/Google Meet link[^.\n]*/gi, '');
  spoken = spoken.replace(/एसएमएस जरिए[^।\.\n]*/gi, '');
  spoken = spoken.replace(/एसएमएस द्वारा[^।\.\n]*/gi, '');

  // 6. Fix duplicate "बजे बजे" or "baje baje"
  spoken = spoken.replace(/\bबजे\s*(?:बजे)+\b/g, 'बजे');
  spoken = spoken.replace(/\b(baje)\s*(?:baje)+\b/gi, 'baje');

  // 7. Strip repeated "खम्मा घणी" in follow-ups
  const khammaMatches = spoken.match(/खम्मा\s*घणी/g);
  if (khammaMatches && khammaMatches.length > 1) {
    let count = 0;
    spoken = spoken.replace(/खम्मा\s*घणी\s*(?:सा)?/g, () => {
      count++;
      return count === 1 ? 'राम राम सा' : '';
    });
  }

  // 8. Fix repeated "सा"
  spoken = spoken.replace(/सा\s+सा\b/g, 'सा');
  spoken = spoken.replace(/(\b\d{1,2}(?::\d{2})?\s*बजे)\s*सा\b/gi, '$1');

  // 9. Clean unnatural textbook words
  spoken = spoken.replace(/निम्नलिखित/g, '');
  spoken = spoken.replace(/अधोलिखित/g, '');
  spoken = spoken.replace(/इण मुजब है सा/g, 'है');
  spoken = spoken.replace(/सुवकत\s*\(सुविधा\)/g, 'सुविधा');
  spoken = spoken.replace(/सुवकत/g, 'सुविधा');
  spoken = spoken.replace(/आपरेशंण/g, 'आपरे वास्ते');

  // 10. Format inline times cleanly
  spoken = spoken.replace(/(\d{1,2}):00\s*(AM|PM)/gi, (_, h, mod) => {
    return isDevanagari ? formatTimeForSpeech(`${h} ${mod}`, true) : `${h} ${mod}`;
  });
  spoken = spoken.replace(/(\d{1,2}):(\d{2})\s*(AM|PM)/gi, (_, h, m, mod) => {
    return isDevanagari ? formatTimeForSpeech(`${h}:${m} ${mod}`, true) : `${h}:${m} ${mod}`;
  });

  // Re-verify no double 'बजे बजे' after time formatting
  spoken = spoken.replace(/\bबजे\s*(?:बजे)+\b/g, 'बजे');

  // 11. Expand doctor titles for natural speech
  spoken = spoken.replace(/\bDr\./gi, 'Doctor');
  spoken = spoken.replace(/\bDr\b/gi, 'Doctor');
  spoken = spoken.replace(/डॉ\./g, 'डॉक्टर');

  // 12. Strip markdown symbols
  spoken = spoken.replace(/^[ \t]*[•\-\*][ \t]*/gm, '');
  spoken = spoken.replace(/[*_~`#\[\]]/g, '');

  // 13. Normalize punctuation and spaces
  spoken = spoken.replace(/\((.*?)\)/g, ' $1 ');
  spoken = spoken.replace(/!+/g, '. ');
  spoken = spoken.replace(/[\r\n]+/g, '. ');
  spoken = spoken.replace(/\.\s*\./g, '.');
  spoken = spoken.replace(/\s+/g, ' ').trim();

  // 14. Keep spoken reply concise: at most 2 direct, clear sentences (lead + operative question)
  const rawSentences = spoken
    .split(/(?<=[.?!।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  if (rawSentences.length > 2) {
    const questionSentence = rawSentences.find((s) =>
      /चावो|चाहते|चाहती|chaheng|prefer|which|time|\?|बजे|खाली|batao|bataiye/i.test(s)
    );
    if (questionSentence && questionSentence !== rawSentences[0]) {
      spoken = `${rawSentences[0]} ${questionSentence}`;
    } else {
      spoken = rawSentences.slice(0, 2).join(' ');
    }
  } else {
    spoken = rawSentences.join(' ');
  }

  // Final sanity cleanup
  spoken = spoken.replace(/\bबजे\s*(?:बजे)+\b/g, 'बजे');
  if (isDevanagari && !/[।?!]$/.test(spoken)) {
    spoken = spoken.replace(/\.*$/, '।');
  }

  return spoken;
}
