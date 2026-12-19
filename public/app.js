// Lucide icons init helper (debounced via requestAnimationFrame to avoid redundant DOM scans)
let iconFramePending = false;
function renderIcons() {
  if (!window.lucide || iconFramePending) return;
  iconFramePending = true;
  requestAnimationFrame(() => {
    iconFramePending = false;
    if (window.lucide) window.lucide.createIcons();
  });
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getDhakaDateStr(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return target.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

// Global Clinic Info & State
let clinicInfo = {};
let queueStatus = null;
let lastLoadedSlots = [];
let currentLang = localStorage.getItem('chishtia_lang') || 'bn';
let selectedSlotValue = '';
let currentPatientType = 'নতুন রোগী';
let currentPaymentMethod = 'Cash at Clinic';

// Bengali & English Day/Month Names
const banglaDays = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const banglaMonths = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const engDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const engMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function formatBanglaDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d.getTime())) return dateStr;
  if (currentLang === 'en') {
    return `${engDays[d.getDay()]}, ${d.getDate()} ${engMonths[d.getMonth()]} ${d.getFullYear()}`;
  }
  const dayName = banglaDays[d.getDay()];
  const dateNum = d.getDate();
  const monthName = banglaMonths[d.getMonth()];
  const year = d.getFullYear();
  return `${dayName}, ${dateNum} ${monthName} ${year}`;
}

// Toast notification helper
let toastTimeout = null;
function showToast(message) {
  const toast = document.getElementById('toastNotification');
  const msg = document.getElementById('toastMessage');
  if (!toast || !msg) return;

  msg.textContent = message;
  toast.classList.remove('translate-y-20', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');
  renderIcons();

  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('translate-y-20', 'opacity-0');
  }, 2800);
}

// 1-Click Clipboard Copy with Toast
function copyNumber(num, msg) {
  const clean = num.replace(/[^0-9]/g, '');
  navigator.clipboard.writeText(clean).then(() => {
    showToast(msg || 'নম্বরটি কপি করা হয়েছে!');
  }).catch(() => {
    showToast(`নম্বর: ${clean}`);
  });
}

// Dynamic Fee Helpers
function getFeeNew() {
  return (clinicInfo && clinicInfo.consultationFeeNew) ? String(clinicInfo.consultationFeeNew).trim() : '৫০০';
}

function getFeeOld() {
  return (clinicInfo && clinicInfo.consultationFeeOld) ? String(clinicInfo.consultationFeeOld).trim() : '৩০০';
}

// Load Clinic Info from Backend
async function loadClinicInfo() {
  try {
    const res = await fetch(`/api/clinic-info?t=${Date.now()}`, { cache: 'no-store' });
    const data = await res.json();
    if (data.success) {
      clinicInfo = data.data;
      updateClinicUI(clinicInfo);
    }
  } catch (err) {
    console.error('Failed to load clinic info:', err);
  }
}

// Update UI with dynamic Clinic details
function updateClinicUI(info) {
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el && text !== undefined && text !== null) el.textContent = text;
  };

  const clinicTitle = (currentLang === 'en' && (!info.clinicName || info.clinicName === 'চিশতিয়া হোমিও ক্লিনিক'))
    ? 'Chishtia Homeo Clinic'
    : (info.clinicName || 'চিশতিয়া হোমিও ক্লিনিক');
  const docTitle = (currentLang === 'en' && (!info.doctorName || info.doctorName.includes('আলাউদ্দ')))
    ? 'Dr. Muhammad Alauddin'
    : (info.doctorName || 'ডাঃ মোঃ আলাউদ্দীন');
  const roleTitle = (currentLang === 'en' && (!info.doctorTitle || info.doctorTitle.includes('কনসালট্যান্ট')))
    ? 'Consultant Homeopath'
    : (info.doctorTitle || 'কনসালট্যান্ট হোমিওপ্যাথ');
  const degTitle = (currentLang === 'en' && (!info.doctorDegree || info.doctorDegree.includes('ডি.এইচ.এম.এস')))
    ? 'B.A., D.H.M.S (B.H.B) Dhaka'
    : (info.doctorDegree || 'বি.এ., ডি.এইচ.এম.এস (বি.এইচ.বি) ঢাকা');
  const regTitle = (currentLang === 'en' && (!info.doctorRegNo || info.doctorRegNo.includes('২২৯৩৭')))
    ? 'Govt. Reg. Physician No: 22937'
    : (info.doctorRegNo || 'গভঃ রেজিস্টার্ড চিকিৎসক নং-২২৯৩৭');
  const hoursTitle = (currentLang === 'en' && (!info.visitingHours || info.visitingHours.includes('বিকাল')))
    ? 'Office: Daily 4:00 PM - 10:00 PM'
    : (info.visitingHours || 'অফিস: প্রতিদিন বিকাল ৪:০০ টা থেকে রাত ১০:০০ টা');
  const resHoursTitle = (currentLang === 'en' && (!info.residenceHours || info.residenceHours.includes('সকাল')))
    ? 'Residence: Daily 7:00 AM - 10:00 AM'
    : (info.residenceHours || 'বাসা: প্রতিদিন সকাল ৭:০০ টা থেকে ১০:০০ টা');
  const addrText = (currentLang === 'en' && (!info.address || info.address.includes('বায়েজিদ')))
    ? 'Bayezid Residential Road, Lane 1, Alo Haque Manzil, Bayezid Bostami, Chattogram'
    : (info.address || 'বায়েজিদ আবাসিক রোড, ১নং গলি, আলো হক মঞ্জিল, বায়েজিদ বোস্তামী, চট্টগ্রাম');

  if (clinicTitle) {
    setText('headerClinicName', clinicTitle);
    setText('heroClinicName', clinicTitle);
    setText('footerClinicName', clinicTitle);
    setText('locationClinicName', clinicTitle);
    document.title = currentLang === 'en'
      ? `${clinicTitle} - ${docTitle} | Online Serial Booking`
      : `${clinicTitle} - ${docTitle} | অনলাইন অ্যাপয়েন্টমেন্ট শিডিউল`;
  }
  if (docTitle) {
    setText('headerDoctorName', `${docTitle} | ${degTitle} • ${roleTitle}`);
    setText('heroDoctorName', docTitle);
    setText('footerDoctorName', docTitle);
    setText('hoverCardDoctorName', docTitle);
    setText('docLightboxName', docTitle);
  }
  setText('heroDoctorTitle', roleTitle);
  setText('hoverCardDoctorTitle', roleTitle);
  setText('docLightboxTitle', roleTitle);
  setText('heroDoctorDegree', degTitle);
  setText('hoverCardDoctorDegree', degTitle);
  setText('docLightboxDegree', degTitle);
  setText('heroDoctorRegNo', regTitle);
  setText('hoverCardDoctorReg', regTitle);
  setText('docLightboxReg', regTitle);
  setText('footerDoctorReg', `(${regTitle})`);

  if (info.clinicSubtitle) {
    setText('heroClinicSubtitle', currentLang === 'en' && info.clinicSubtitle.includes('লক্ষণ')
      ? 'Proper symptom-based treatment for all diseases'
      : info.clinicSubtitle);
  }

  if (clinicTitle && docTitle) {
    const shortLoc = currentLang === 'en' ? 'Bayezid Bostami, Chattogram' : 'বায়েজিদ বোস্তামী, চট্টগ্রাম';
    setText('formSubtitle', `${clinicTitle} • ${docTitle} • ${shortLoc}`);
  }
  setText('infoVisitingHours', hoursTitle);
  setText('infoResidenceHours', resHoursTitle);
  setText('heroVisitingHours', hoursTitle);
  setText('heroResidenceHours', resHoursTitle);
  setText('locationHours', hoursTitle);
  setText('locationResidenceHours', resHoursTitle);
  setText('hoverCardHours', `🕒 ${hoursTitle} | ${resHoursTitle}`);
  setText('docLightboxHours', `🕒 ${hoursTitle} | ${resHoursTitle}`);
  setText('clinicLightboxHours', `🕒 ${hoursTitle} | ${resHoursTitle}`);

  setText('heroFullAddress', `${currentLang === 'en' ? 'Office' : 'অফিস'}: ${addrText}`);
  setText('modalChamberAddress', addrText);
  setText('docLightboxContact', addrText);
  setText('clinicLightboxAddr', addrText);
  setText('clinicLightboxDoc', `${docTitle} | ${degTitle} • ${regTitle}`);
  setText('footerAddressLine', `${currentLang === 'en' ? 'Office' : 'অফিস'}: ${addrText}`);

  if (info.phone) {
    const cleanPhone = info.phone.replace(/[^0-9+]/g, '');
    const callBtn = document.getElementById('callDoctorBtn');
    if (callBtn) callBtn.href = `tel:${cleanPhone}`;
    const locCallBtn = document.getElementById('locationCallBtn');
    if (locCallBtn) locCallBtn.href = `tel:${cleanPhone}`;
    const mobCallBtn = document.getElementById('mobileCallBtn');
    if (mobCallBtn) mobCallBtn.href = `tel:${cleanPhone}`;
    setText('headerPhoneText', info.phone);

    const h1 = document.getElementById('heroHelpline1');
    if (h1) {
      h1.href = `tel:${cleanPhone}`;
      h1.textContent = info.phone;
    }

    const waDigits = (info.whatsapp || info.phone).replace(/[^0-9]/g, '');
    const waNum = waDigits.startsWith('88') ? waDigits : `88${waDigits}`;
    const clinicLabel = encodeURIComponent(info.clinicName || 'চিশতিয়া হোমিও ক্লিনিক');
    const waHref = `https://wa.me/${waNum}?text=%E0%A6%86%E0%A6%B8%E0%A6%B8%E0%A6%BE%E0%A6%B2%E0%A6%BE%E0%A6%AE%E0%A7%81%20%E0%A6%86%E0%A6%B2%E0%A6%BE%E0%A6%87%E0%A6%95%E0%A7%81%E0%A6%AE,%20%E0%A6%86%E0%A6%AE%E0%A6%BF%20${clinicLabel}%20%E0%A6%B8%E0%A6%BF%E0%A6%B0%E0%A6%BF%E0%A7%9F%E0%A6%BE%E0%A6%B2%20%E0%A6%B8%E0%A6%AE%E0%A7%8D%E0%A6%AA%E0%A6%B0%E0%A7%8D%E0%A6%95%E0%A7%87%20%E0%A6%9C%E0%A6%BE%E0%A6%A8%E0%A6%A4%E0%A7%87%20%E0%A6%9A%E0%A6%BE%E0%A6%87%E0%A5%A4`;
    const waBtn = document.getElementById('whatsappActionBtn');
    if (waBtn) waBtn.href = waHref;
    const mobWaBtn = document.getElementById('mobileWaBtn');
    if (mobWaBtn) mobWaBtn.href = waHref;
  }

  const locAddr = document.getElementById('locationClinicAddress');
  const addrSpan = locAddr ? locAddr.querySelector('span') : null;
  if (addrSpan) addrSpan.textContent = `${currentLang === 'en' ? 'Office' : 'অফিস'}: ${addrText}`;

  if (info.phoneSecondary) {
    const h2 = document.getElementById('heroHelpline2');
    if (h2) {
      h2.href = `tel:${info.phoneSecondary.replace(/[^0-9+]/g, '')}`;
      h2.textContent = info.phoneSecondary;
    }
  }
  const phones = [info.phone, info.phoneSecondary].filter(Boolean).join(', ');
  if (phones) setText('locationPhones', phones);
  if (hoursTitle || phones) {
    setText('footerInfoLine', currentLang === 'en'
      ? `${hoursTitle} | ${resHoursTitle} | Mobile: ${phones}`
      : `${hoursTitle} | ${resHoursTitle} | মোবাইল: ${phones}`);
  }
  if (info.bkashNumber) {
    setText('payBkashNum', info.bkashNumber);
  }
  if (info.nagadNumber) {
    setText('payNagadNum', info.nagadNumber);
  }
  if (info.rocketNumber) {
    setText('payRocketNum', info.rocketNumber);
  } else if (info.bkashNumber) {
    setText('payRocketNum', info.bkashNumber);
  }

  const gwWrap = document.getElementById('onlineGatewayWrap');
  const gwBtn = document.getElementById('onlinePayGatewayBtn');
  if (gwWrap && gwBtn) {
    if (info.onlineGatewayLink && info.onlineGatewayLink.trim()) {
      gwBtn.href = info.onlineGatewayLink.trim();
      gwWrap.classList.remove('hidden');
    } else {
      gwWrap.classList.add('hidden');
    }
  }

  const mapIframe = document.getElementById('clinicMapIframe');
  if (mapIframe && info.googleMapsEmbedUrl) {
    mapIframe.src = info.googleMapsEmbedUrl;
  }
  const mapDirBtn = document.getElementById('googleMapsDirBtn');
  if (mapDirBtn && info.googleMapsUrl) {
    mapDirBtn.href = info.googleMapsUrl;
  }
  const gbpBtn = document.getElementById('googleBusinessBtn');
  if (gbpBtn && info.googleBusinessProfileUrl) {
    gbpBtn.href = info.googleBusinessProfileUrl;
  }

  // Dynamic Consultation Fee updates across all sections
  const feeNew = getFeeNew();
  const feeOld = getFeeOld();
  const activeFee = currentPatientType === 'নতুন রোগী' ? feeNew : feeOld;
  if (currentLang === 'en') {
    setText('feeBadgeNew', `Visit: ${feeNew}/-`);
    setText('feeBadgeOld', `Visit: ${feeOld}/-`);
    setText('feeBadgeDisplay', `Fee: ${activeFee}/-`);
    setText('payFeeNotice', `New Patient: ${feeNew}/- BDT | Follow-up: ${feeOld}/- BDT`);
  } else {
    setText('feeBadgeNew', `ভিজিট: ${feeNew}/-`);
    setText('feeBadgeOld', `ভিজিট: ${feeOld}/-`);
    setText('feeBadgeDisplay', `ফি: ${activeFee}/-`);
    setText('payFeeNotice', info.consultationFee || `নতুন রোগী: ${feeNew}/- টাকা | পুরাতন রোগী: ${feeOld}/- টাকা`);
  }

  updateLiveSummary();
}

// Patient Type Switcher
function selectPatientType(type) {
  currentPatientType = type;
  const cardNew = document.getElementById('typeCardNew');
  const cardOld = document.getElementById('typeCardOld');
  const feeDisplay = document.getElementById('feeBadgeDisplay');
  const radios = document.getElementsByName('patientType');

  for (let r of radios) {
    if (r.value === type) r.checked = true;
  }

  const feeNew = getFeeNew();
  const feeOld = getFeeOld();
  const feeLabelPrefix = currentLang === 'en' ? 'Fee' : 'ফি';

  if (type === 'নতুন রোগী') {
    cardNew.classList.add('border-emerald-500', 'bg-emerald-50/50');
    cardNew.classList.remove('border-slate-200', 'bg-white');
    cardOld.classList.remove('border-emerald-500', 'bg-emerald-50/50');
    cardOld.classList.add('border-slate-200', 'bg-white');
    if (feeDisplay) feeDisplay.textContent = `${feeLabelPrefix}: ${feeNew}/-`;
  } else {
    cardOld.classList.add('border-emerald-500', 'bg-emerald-50/50');
    cardOld.classList.remove('border-slate-200', 'bg-white');
    cardNew.classList.remove('border-emerald-500', 'bg-emerald-50/50');
    cardNew.classList.add('border-slate-200', 'bg-white');
    if (feeDisplay) feeDisplay.textContent = `${feeLabelPrefix}: ${feeOld}/-`;
  }
  updateLiveSummary();
}

// Payment Channel Selector (bKash / Nagad / Rocket / Online Gateway)
function selectPaymentChannel(channel, btn) {
  const input = document.getElementById('paymentChannel');
  if (input) input.value = channel;

  document.querySelectorAll('.pay-channel-btn').forEach(b => {
    b.className = 'pay-channel-btn px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-center cursor-pointer hover:border-emerald-400 transition';
  });

  if (btn) {
    const activeStyles = {
      bKash: 'pay-channel-btn px-3 py-2 rounded-xl border-2 border-pink-500 bg-pink-50 text-pink-800 font-bold text-center cursor-pointer transition',
      Nagad: 'pay-channel-btn px-3 py-2 rounded-xl border-2 border-orange-500 bg-orange-50 text-orange-800 font-bold text-center cursor-pointer transition',
      Rocket: 'pay-channel-btn px-3 py-2 rounded-xl border-2 border-purple-600 bg-purple-50 text-purple-800 font-bold text-center cursor-pointer transition',
      'Online Gateway': 'pay-channel-btn px-3 py-2 rounded-xl border-2 border-emerald-600 bg-emerald-50 text-emerald-900 font-bold text-center cursor-pointer transition'
    };
    btn.className = activeStyles[channel] || activeStyles['Online Gateway'];
  }

  updateLiveSummary();
}

// Payment method switcher
function handlePaymentChange(method) {
  currentPaymentMethod = method;
  const details = document.getElementById('mobileBankingDetails');
  const labelCash = document.getElementById('labelPayCash');
  const labelMobile = document.getElementById('labelPayMobile');

  if (method !== 'Cash at Clinic') {
    details.classList.remove('hidden');
    labelMobile.classList.add('border-emerald-500', 'bg-emerald-50/50');
    labelMobile.classList.remove('border-slate-200', 'bg-white');
    labelCash.classList.remove('border-emerald-500', 'bg-emerald-50/50');
    labelCash.classList.add('border-slate-200', 'bg-white');
    document.getElementById('paymentTrxId').required = true;
    document.getElementById('paymentPhone').required = true;
  } else {
    details.classList.add('hidden');
    labelCash.classList.add('border-emerald-500', 'bg-emerald-50/50');
    labelCash.classList.remove('border-slate-200', 'bg-white');
    labelMobile.classList.remove('border-emerald-500', 'bg-emerald-50/50');
    labelMobile.classList.add('border-slate-200', 'bg-white');
    document.getElementById('paymentTrxId').required = false;
    document.getElementById('paymentPhone').required = false;
  }
  updateLiveSummary();
  updateStepProgress();
  renderIcons();
}

// Quick interactive symptom tag toggle
function toggleSymptomTag(tagText, btn) {
  const textarea = document.getElementById('symptoms');
  let currentVal = textarea.value.trim();

  if (currentVal.includes(tagText)) {
    // Remove it
    const regex = new RegExp(`(,\\s*)?${tagText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g');
    currentVal = currentVal.replace(regex, '').replace(/^,\s*/, '').trim();
    textarea.value = currentVal;
    // De-activate styling
    btn.classList.remove('bg-emerald-600', 'text-white', 'border-emerald-600');
    btn.classList.add('bg-white', 'text-slate-700', 'border-slate-200');
  } else {
    // Add it
    if (!currentVal) {
      textarea.value = tagText;
    } else {
      textarea.value = `${currentVal}, ${tagText}`;
    }
    // Activate styling
    btn.classList.add('bg-emerald-600', 'text-white', 'border-emerald-600');
    btn.classList.remove('bg-white', 'text-slate-700', 'border-slate-200');
  }
  textarea.focus();
  updateStepProgress();
}

// File select preview helper
function handleFileSelect(event) {
  const file = event.target.files[0];
  const label = document.getElementById('fileUploadName');
  if (file) {
    label.textContent = `নির্বাচিত ফাইল: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    label.classList.add('text-emerald-700', 'font-bold');
    label.classList.remove('text-slate-400');
  } else {
    label.textContent = 'JPG, PNG বা PDF (সর্বোচ্চ ৫ মেগাবাইট)';
    label.classList.remove('text-emerald-700', 'font-bold');
    label.classList.add('text-slate-400');
  }
}

function updateQuickDateButtons(dateStr) {
  const todayStr = getDhakaDateStr(0);
  const tomorrowStr = getDhakaDateStr(1);
  const btnToday = document.getElementById('btnDateToday');
  const btnTomorrow = document.getElementById('btnDateTomorrow');
  if (!btnToday || !btnTomorrow) return;

  const activeCls = 'px-3 py-1 text-xs font-semibold rounded-lg bg-emerald-600 text-white shadow-sm transition cursor-pointer';
  const inactiveCls = 'px-3 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer';

  btnToday.className = dateStr === todayStr ? activeCls : inactiveCls;
  btnTomorrow.className = dateStr === tomorrowStr ? activeCls : inactiveCls;
}

// Quick Date Selection Helper (0 for today, 1 for tomorrow)
function setQuickDate(offsetDays) {
  const dateStr = getDhakaDateStr(offsetDays);
  const dateInput = document.getElementById('appointmentDate');
  dateInput.value = dateStr;
  updateQuickDateButtons(dateStr);

  document.getElementById('selectedDateHuman').textContent = formatBanglaDate(dateStr);
  loadSlots(dateStr);
  updateLiveSummary();
}

// Select a visual slot chip
function selectSlotChip(slotText) {
  selectedSlotValue = slotText;
  const nativeSelect = document.getElementById('timeSlot');
  nativeSelect.value = slotText;

  // Toggle visual active state across all chips
  document.querySelectorAll('.slot-chip').forEach(chip => {
    if (chip.getAttribute('data-slot') === slotText) {
      chip.className = 'slot-chip selected p-2.5 rounded-xl border font-bold text-center cursor-pointer flex flex-col items-center justify-center transition shadow-md bg-emerald-700 text-white border-emerald-500';
      const checkIcon = chip.querySelector('.slot-check-icon');
      if (checkIcon) checkIcon.classList.remove('hidden');
    } else {
      chip.className = 'slot-chip p-2.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-400 font-semibold text-center cursor-pointer flex flex-col items-center justify-center transition hover:bg-emerald-50/30 text-slate-800 shadow-sm';
      const checkIcon = chip.querySelector('.slot-check-icon');
      if (checkIcon) checkIcon.classList.add('hidden');
    }
  });

  updateLiveSummary();
  updateStepProgress();
  renderIcons();
}

// Render Visual Time Slot Chips into Morning (Residence), Afternoon (Office) & Night (Office) groups
function renderVisualSlotChips(slots) {
  const morningWrap = document.getElementById('morningShiftWrap');
  const morningContainer = document.getElementById('morningSlotsContainer');
  const afternoonContainer = document.getElementById('afternoonSlotsContainer');
  const nightContainer = document.getElementById('nightSlotsContainer');

  if (morningContainer) morningContainer.innerHTML = '';
  afternoonContainer.innerHTML = '';
  nightContainer.innerHTML = '';

  let morningList = [];
  let afternoonList = [];
  let nightList = [];

  slots.forEach(item => {
    const startHour = item.slot.substring(0, 2);
    const isAm = item.slot.toUpperCase().includes('AM');
    if (isAm) {
      morningList.push(item);
    } else if (['04', '05', '06'].includes(startHour)) {
      afternoonList.push(item);
    } else {
      nightList.push(item);
    }
  });

  const renderGroup = (container, list) => {
    if (!container) return;
    if (list.length === 0) {
      container.innerHTML = `<div class="col-span-3 text-center text-slate-400 py-2">${currentLang === 'en' ? 'No slots available' : 'কোনো স্লট নেই'}</div>`;
      return;
    }
    list.forEach(item => {
      const remaining = item.capacity - item.booked;
      const isAvailable = item.available && remaining > 0;
      const isSelected = selectedSlotValue === item.slot;

      const card = document.createElement('div');
      card.setAttribute('data-slot', item.slot);

      if (!isAvailable) {
        card.className = 'p-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-400 text-center cursor-not-allowed flex flex-col items-center justify-center';
        card.innerHTML = `
          <span class="font-semibold text-xs line-through">${escapeHtml(item.slot)}</span>
          <span class="text-[10px] text-rose-500 font-bold mt-0.5">${currentLang === 'en' ? 'Full (Booked)' : 'পূর্ণ (বুকড্)'}</span>
        `;
      } else {
        card.className = isSelected
          ? 'slot-chip selected p-2.5 rounded-xl border font-bold text-center cursor-pointer flex flex-col items-center justify-center transition shadow-md bg-emerald-700 text-white border-emerald-500'
          : 'slot-chip p-2.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-400 font-semibold text-center cursor-pointer flex flex-col items-center justify-center transition hover:bg-emerald-50/30 text-slate-800 shadow-sm';

        card.innerHTML = `
          <div class="flex items-center gap-1 font-bold text-xs">
            <span>${escapeHtml(item.slot)}</span>
            <i data-lucide="check" class="slot-check-icon w-3.5 h-3.5 text-white ${isSelected ? '' : 'hidden'}"></i>
          </div>
          <span class="text-[10px] ${isSelected ? 'text-emerald-100' : 'text-emerald-700'} font-semibold mt-0.5">
            🟢 ${currentLang === 'en' ? `${remaining} slots open` : `${remaining}টি আসন খালি`}
          </span>
        `;
        card.onclick = () => selectSlotChip(item.slot);
      }
      container.appendChild(card);
    });
  };

  if (morningWrap) {
    if (morningList.length === 0) {
      morningWrap.classList.add('hidden');
    } else {
      morningWrap.classList.remove('hidden');
      renderGroup(morningContainer, morningList);
    }
  }
  renderGroup(afternoonContainer, afternoonList);
  renderGroup(nightContainer, nightList);
  renderIcons();
}

// Fetch Slots for a given date
async function loadSlots(dateStr) {
  const slotSelect = document.getElementById('timeSlot');
  const notice = document.getElementById('slotNotice');
  const morningContainer = document.getElementById('morningSlotsContainer');
  const afternoonContainer = document.getElementById('afternoonSlotsContainer');
  const nightContainer = document.getElementById('nightSlotsContainer');

  const loadingHtml = `<div class="col-span-3 text-center text-slate-400 py-2">${currentLang === 'en' ? 'Loading slots...' : 'স্লট লোড হচ্ছে...'}</div>`;
  if (morningContainer) morningContainer.innerHTML = loadingHtml;
  afternoonContainer.innerHTML = loadingHtml;
  nightContainer.innerHTML = loadingHtml;

  slotSelect.innerHTML = '<option value="">স্লট লোড হচ্ছে...</option>';
  slotSelect.disabled = true;

  try {
    const res = await fetch(`/api/slots?date=${dateStr}`);
    const data = await res.json();

    slotSelect.innerHTML = '';
    if (data.success && data.slots && data.slots.length > 0) {
      slotSelect.appendChild(new Option('-- সময় স্লট বেছে নিন --', ''));
      let availableCount = 0;
      let firstAvailableSlot = null;

      data.slots.forEach(item => {
        const remaining = item.capacity - item.booked;
        let optText = `${item.slot}`;
        if (remaining <= 0) {
          optText += ` (পূর্ণ / বুকড্)`;
        } else {
          optText += ` (খালি আছে: ${remaining}টি)`;
          availableCount++;
          if (!firstAvailableSlot) firstAvailableSlot = item.slot;
        }

        const opt = new Option(optText, item.slot);
        if (!item.available) {
          opt.disabled = true;
        }
        slotSelect.appendChild(opt);
      });

      slotSelect.disabled = false;

      // Auto-select first available slot if nothing selected or current not available
      const currentStillAvailable = data.slots.some(s => s.slot === selectedSlotValue && s.available);
      if (!currentStillAvailable && firstAvailableSlot) {
        selectedSlotValue = firstAvailableSlot;
        slotSelect.value = firstAvailableSlot;
      }

      lastLoadedSlots = data.slots;
      renderVisualSlotChips(data.slots);

      if (availableCount > 0) {
        notice.textContent = currentLang === 'en'
          ? `✓ ${availableCount} time slots open for booking`
          : `✓ ${availableCount}টি সময় স্লট বুকিংয়ের জন্য উন্মুক্ত রয়েছে`;
        notice.className = 'text-xs font-semibold text-emerald-700';
      } else {
        notice.textContent = currentLang === 'en'
          ? '⚠️ All slots booked for this date. Please select another date.'
          : '⚠️ এই তারিখের সব স্লট বুকড্ হয়েছে। অন্য তারিখ নির্বাচন করুন।';
        notice.className = 'text-xs font-bold text-amber-700';
      }
    } else {
      slotSelect.innerHTML = '<option value="">কোনো স্লট পাওয়া যায়নি</option>';
      notice.textContent = 'কোনো স্লট পাওয়া যায়নি।';
      afternoonContainer.innerHTML = '<div class="col-span-3 text-center text-slate-400 py-2">কোনো স্লট নেই</div>';
      nightContainer.innerHTML = '<div class="col-span-3 text-center text-slate-400 py-2">কোনো স্লট নেই</div>';
    }
  } catch (err) {
    console.error('Error fetching slots:', err);
    slotSelect.innerHTML = '<option value="">স্লট লোড করতে সমস্যা হয়েছে</option>';
  }
  updateLiveSummary();
  updateStepProgress();
}

// Initialize Date Picker
function initDatePicker() {
  const dateInput = document.getElementById('appointmentDate');
  const minDate = getDhakaDateStr(0);

  dateInput.min = minDate;
  dateInput.value = minDate;
  updateQuickDateButtons(minDate);
  document.getElementById('selectedDateHuman').textContent = formatBanglaDate(minDate);

  if (!dateInput.dataset.bound) {
    dateInput.dataset.bound = 'true';
    dateInput.addEventListener('change', (e) => {
      if (e.target.value) {
        updateQuickDateButtons(e.target.value);
        document.getElementById('selectedDateHuman').textContent = formatBanglaDate(e.target.value);
        loadSlots(e.target.value);
        updateLiveSummary();
      }
    });
  }
  return loadSlots(minDate);
}

// Update Real-Time Live Booking Summary Card
function updateLiveSummary() {
  const dateInput = document.getElementById('appointmentDate');
  const nameInput = document.getElementById('patientName');

  const sumDateSlot = document.getElementById('sumDateSlot');
  const sumPatientName = document.getElementById('sumPatientName');
  const sumPatientTypeFee = document.getElementById('sumPatientTypeFee');
  const sumPaymentMode = document.getElementById('sumPaymentMode');

  if (sumDateSlot) {
    const dVal = dateInput ? dateInput.value : '';
    const sVal = selectedSlotValue || (currentLang === 'en' ? 'Select slot' : 'স্লট বাছুন');
    sumDateSlot.textContent = `${dVal ? dVal : (currentLang === 'en' ? 'Date' : 'তারিখ')} | ${sVal}`;
  }

  if (sumPatientName) {
    const nVal = nameInput ? nameInput.value.trim() : '';
    sumPatientName.textContent = nVal || (currentLang === 'en' ? 'Enter name...' : 'নাম লিখুন...');
  }

  if (sumPatientTypeFee) {
    const feeText = currentPatientType === 'নতুন রোগী' ? `${getFeeNew()}/-` : `${getFeeOld()}/-`;
    const typeLabel = currentLang === 'en'
      ? (currentPatientType === 'নতুন রোগী' ? 'New Patient' : 'Follow-up')
      : currentPatientType;
    sumPatientTypeFee.textContent = `${typeLabel} (${feeText})`;
  }

  if (sumPaymentMode) {
    const channelVal = (document.getElementById('paymentChannel') || {}).value || 'bKash';
    if (currentLang === 'en') {
      sumPaymentMode.textContent = currentPaymentMethod === 'Cash at Clinic' ? 'Cash at Clinic' : `${channelVal} (Online)`;
    } else {
      sumPaymentMode.textContent = currentPaymentMethod === 'Cash at Clinic' ? 'ক্লিনিকে নগদ (Cash)' : `${channelVal} (অনলাইন)`;
    }
  }
}

// Handle Form Submission
document.getElementById('appointmentForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  
  const submitBtn = document.getElementById('submitBtn');
  const originalBtnHtml = submitBtn.innerHTML;

  // Validate form
  const form = e.target;
  const formData = new FormData(form);

  // Set loading state
  submitBtn.disabled = true;
  submitBtn.innerHTML = `
    <svg class="animate-spin -ml-1 mr-2 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
    </svg>
    <span>সংরক্ষণ হচ্ছে ও টেলিগ্রামে পাঠানো হচ্ছে...</span>
  `;

  try {
    const res = await fetch('/api/appointments', {
      method: 'POST',
      body: formData
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      alert(data.message || 'অ্যাপয়েন্টমেন্ট গ্রহণ করতে সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
      renderIcons();
      return;
    }

    // Success! Show Confirmation Modal
    showSuccessModal(data.appointment);
    form.reset();
    document.querySelectorAll('#appointmentForm button.badge-btn').forEach(btn => {
      btn.classList.remove('bg-emerald-600', 'text-white', 'border-emerald-600');
      btn.classList.add('bg-white', 'text-slate-700', 'border-slate-200');
    });
    selectPatientType('নতুন রোগী');
    handlePaymentChange('Cash at Clinic');
    initDatePicker(); // reset date & slots
    loadQueueStatus(); // refresh today's queue counter
    updateStepProgress();
    const uploadLabel = document.getElementById('fileUploadName');
    if (uploadLabel) {
      uploadLabel.textContent = currentLang === 'en' ? 'JPG, PNG or PDF (Max 5 MB)' : 'JPG, PNG বা PDF (সর্বোচ্চ ৫ মেগাবাইট)';
      uploadLabel.classList.remove('text-emerald-700', 'font-bold');
      uploadLabel.classList.add('text-slate-400');
    }

  } catch (err) {
    console.error('Submission error:', err);
    alert('সার্ভারে যোগাযোগ করতে ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ বা সার্ভার চেক করুন।');
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalBtnHtml;
    renderIcons();
  }
});

// Modal Show/Hide
function showSuccessModal(appointment) {
  document.getElementById('modalSerial').textContent = appointment.id;
  document.getElementById('modalPatientName').textContent = appointment.patientName;
  document.getElementById('modalDate').textContent = appointment.appointmentDate;
  document.getElementById('modalSlot').textContent = appointment.timeSlot;
  document.getElementById('modalReceiptLink').href = `/receipt/${appointment.id}`;

  const modal = document.getElementById('successModal');
  modal.classList.remove('hidden');
  renderIcons();
}

function closeSuccessModal() {
  document.getElementById('successModal').classList.add('hidden');
}

// ==================== PATIENT SELF-SERVICE PORTAL ====================
let portalDataCache = null;
let activePortalTab = 'bookings';

function openSearchModal() {
  const modal = document.getElementById('searchSerialModal');
  if (modal) {
    modal.classList.remove('hidden');
    document.getElementById('searchSerialInput').focus();
    renderIcons();
  }
}

function closeSearchModal() {
  const modal = document.getElementById('searchSerialModal');
  if (modal) {
    modal.classList.add('hidden');
  }
}

function switchPortalTab(tab) {
  activePortalTab = tab;
  ['bookings', 'prescriptions', 'history', 'followup'].forEach(t => {
    const btn = document.getElementById(`pTabBtn_${t}`);
    if (!btn) return;
    if (t === tab) {
      btn.className = 'portal-tab-btn px-2.5 py-2 rounded-lg font-bold bg-white text-[#064e3b] shadow-sm transition cursor-pointer';
    } else {
      btn.className = 'portal-tab-btn px-2.5 py-2 rounded-lg font-semibold text-[#4b635a] hover:text-[#064e3b] transition cursor-pointer';
    }
  });
  renderPortalTab();
}

function bookFollowupFromPortal() {
  closeSearchModal();
  selectPatientType('পুরাতন রোগী (ফলোআপ)');
  const formEl = document.getElementById('bookingFormSection');
  if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (portalDataCache && portalDataCache.patientProfile) {
    const p = portalDataCache.patientProfile;
    if (p.patientName && document.getElementById('patientName')) document.getElementById('patientName').value = p.patientName;
    if (p.phone && document.getElementById('phone')) document.getElementById('phone').value = p.phone;
    if (p.age && document.getElementById('age')) document.getElementById('age').value = p.age;
    updateLiveSummary();
    updateStepProgress();
  }
  showToast(currentLang === 'en' ? 'Follow-up details pre-filled!' : 'ফলো-আপ তথ্য ফর্মে যুক্ত হয়েছে!');
}

function renderPortalTab() {
  const container = document.getElementById('searchResultsContainer');
  if (!container || !portalDataCache) return;

  const isEn = currentLang === 'en';
  const d = portalDataCache;
  let profileBanner = '';
  if (d.patientProfile) {
    profileBanner = `
      <div class="p-3.5 rounded-2xl bg-gradient-to-r from-[#043927] to-[#065f46] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <p class="font-bold text-sm">${escapeHtml(d.patientProfile.patientName) || (isEn ? 'Patient' : 'রোগী')}</p>
          <p class="text-[11px] text-emerald-200 tabular-nums">${escapeHtml(d.patientProfile.phone || '')} ${d.patientProfile.age ? '• ' + escapeHtml(d.patientProfile.age) + (isEn ? ' yrs' : ' বছর') : ''}</p>
        </div>
        <div class="flex gap-1.5 text-[10px]">
          <span class="bg-white/15 px-2.5 py-1 rounded-full">${isEn ? 'Visits' : 'ভিজিট'}: ${d.appointments.length}</span>
          <span class="bg-white/15 px-2.5 py-1 rounded-full">Rx: ${d.prescriptions.length}</span>
        </div>
      </div>
    `;
  }

  let bodyHtml = '';

  if (activePortalTab === 'bookings') {
    if (!d.appointments.length) {
      bodyHtml = `<p class="text-xs text-[#6e857c] text-center py-6">${isEn ? 'No bookings found.' : 'কোনো বুকিং পাওয়া যায়নি।'}</p>`;
    } else {
      bodyHtml = d.appointments.map(item => `
        <div class="p-3.5 bg-[#f4faf7] border border-emerald-900/10 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div class="space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-bold text-[#064e3b] font-mono text-sm">${escapeHtml(item.id)}</span>
              <span class="px-2 py-0.5 rounded-full font-bold text-[10px] ${item.status === 'Completed' ? 'bg-emerald-600 text-white' : (item.status === 'Confirmed' ? 'bg-sky-600 text-white' : 'bg-amber-100 text-amber-800')}">${escapeHtml(item.status)}</span>
            </div>
            <p class="text-[11px] text-[#4b635a]">${isEn ? 'Date' : 'তারিখ'}: <b>${escapeHtml(item.appointmentDate)}</b> • ${escapeHtml(item.timeSlot)}</p>
            <p class="text-[11px] text-[#6e857c]">${isEn ? 'Symptoms' : 'লক্ষণ'}: ${escapeHtml(item.symptoms || '-')}</p>
          </div>
          <div class="flex sm:flex-col gap-1.5 shrink-0">
            <a href="${escapeHtml(item.receiptUrl)}" target="_blank" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-center shadow-sm">
              ${isEn ? 'Token Slip' : 'টোকেন স্লিপ'}
            </a>
            ${item.prescriptionUrl ? `<a href="${escapeHtml(item.prescriptionUrl)}" target="_blank" class="px-3 py-1.5 bg-[#064e3b] text-white font-semibold rounded-xl text-center">${isEn ? 'View Rx' : 'প্রেসক্রিপশন'}</a>` : ''}
          </div>
        </div>
      `).join('');
    }
  } else if (activePortalTab === 'prescriptions') {
    if (!d.prescriptions.length) {
      bodyHtml = `<p class="text-xs text-[#6e857c] text-center py-6">${isEn ? 'No digital prescriptions recorded yet.' : 'এখনো কোনো ডিজিটাল প্রেসক্রিপশন তৈরি হয়নি।'}</p>`;
    } else {
      bodyHtml = d.prescriptions.map(rx => {
        const medsList = (rx.medicines || []).slice(0, 3).map(m => `${m.name || ''} ${m.potency || ''}`.trim()).filter(Boolean).join(', ');
        return `
          <div class="p-3.5 bg-white border border-emerald-900/15 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
            <div class="space-y-1">
              <div class="flex items-center gap-2">
                <span class="font-bold text-[#064e3b] font-mono">${escapeHtml(rx.id)}</span>
                <span class="text-[11px] text-[#6e857c]">${escapeHtml((rx.createdAt || '').split('T')[0])}</span>
              </div>
              <p class="font-semibold text-[#0f241d]">${escapeHtml(rx.diagnosis || rx.chiefComplaints || (isEn ? 'Homeopathic Prescription' : 'হোমিওপ্যাথিক প্রেসক্রিপশন'))}</p>
              ${medsList ? `<p class="text-[11px] text-emerald-700 font-medium">℞ ${escapeHtml(medsList)}</p>` : ''}
            </div>
            <a href="${escapeHtml(rx.prescriptionUrl)}" target="_blank" class="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-center shrink-0">
              ${isEn ? 'Open & Print Rx' : 'দেখুন ও প্রিন্ট করুন'}
            </a>
          </div>
        `;
      }).join('');
    }
  } else if (activePortalTab === 'history') {
    const ch = d.caseHistory;
    if (!ch && !d.appointments.length) {
      bodyHtml = `<p class="text-xs text-[#6e857c] text-center py-6">${isEn ? 'No treatment history found.' : 'চিকিৎসার কোনো ইতিহাস পাওয়া যায়নি।'}</p>`;
    } else {
      const caseBox = ch ? `
        <div class="p-4 bg-[#f4faf7] border border-emerald-900/15 rounded-2xl space-y-2 text-xs">
          <p class="font-bold text-[#064e3b] flex items-center gap-1.5">🩺 ${isEn ? 'Constitutional Profile' : 'ধাতুগত ও কেস রেকর্ড'}</p>
          <div class="grid grid-cols-2 gap-2 text-[11px]">
            <div><span class="text-[#6e857c]">${isEn ? 'Thermal:' : 'কাতরতা:'}</span> <b>${escapeHtml(ch.thermal || '-')}</b></div>
            <div><span class="text-[#6e857c]">${isEn ? 'Thirst:' : 'পিপাসা:'}</span> <b>${escapeHtml(ch.thirst || '-')}</b></div>
            <div><span class="text-[#6e857c]">${isEn ? 'Appetite:' : 'ক্ষুধা:'}</span> <b>${escapeHtml(ch.appetite || '-')}</b></div>
            <div><span class="text-[#6e857c]">${isEn ? 'Sleep:' : 'ঘুম:'}</span> <b>${escapeHtml(ch.sleep || '-')}</b></div>
          </div>
          ${ch.pastIllness ? `<p class="text-[11px] text-[#4b635a]"><span class="font-semibold">${isEn ? 'Past Illness:' : 'পূর্বের রোগ:'}</span> ${escapeHtml(ch.pastIllness)}</p>` : ''}
        </div>
      ` : '';
      const visitsBox = d.appointments.map(a => `
        <div class="p-3 bg-white border border-emerald-900/10 rounded-xl text-xs">
          <div class="flex justify-between font-semibold text-[#064e3b]">
            <span>${escapeHtml(a.appointmentDate)} (${escapeHtml(a.status)})</span>
            <span class="font-mono">${escapeHtml(a.id)}</span>
          </div>
          <p class="text-[11px] text-[#4b635a] mt-1">${escapeHtml(a.symptoms || '')}</p>
        </div>
      `).join('');
      bodyHtml = caseBox + visitsBox;
    }
  } else if (activePortalTab === 'followup') {
    const upcomingHtml = d.upcomingAppointments.map(u => `
      <div class="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-2 text-xs">
        <div>
          <span class="text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-full">${isEn ? 'Upcoming Slot' : 'আসন্ন অ্যাপয়েন্টমেন্ট'}</span>
          <p class="font-bold text-[#064e3b] mt-1">${escapeHtml(u.appointmentDate)} • ${escapeHtml(u.timeSlot)}</p>
          <p class="text-[11px] text-[#4b635a]">${escapeHtml(u.id)} (${escapeHtml(u.status)})</p>
        </div>
        <a href="${escapeHtml(u.receiptUrl)}" target="_blank" class="px-3 py-1.5 bg-[#064e3b] text-white font-semibold rounded-xl">${isEn ? 'Slip' : 'স্লিপ'}</a>
      </div>
    `).join('');

    const folHtml = (d.followups || []).map(f => `
      <div class="p-3.5 bg-white border border-emerald-900/15 rounded-2xl flex items-center justify-between gap-2 text-xs">
        <div>
          <p class="font-bold text-[#064e3b]">${isEn ? 'Follow-up Due:' : 'পরবর্তী ফলো-আপ তারিখ:'} ${escapeHtml(f.dueDate)}</p>
          <p class="text-[11px] text-[#6e857c]">${escapeHtml(f.symptoms || '')} (${escapeHtml(f.daysDuration || 15)} ${isEn ? 'days' : 'দিন'})</p>
        </div>
        <button type="button" onclick="bookFollowupFromPortal()" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl cursor-pointer">
          ${isEn ? 'Book Now' : 'বুক করুন'}
        </button>
      </div>
    `).join('');

    bodyHtml = (upcomingHtml || folHtml)
      ? upcomingHtml + folHtml
      : `
        <div class="text-center py-6 space-y-3">
          <p class="text-xs text-[#6e857c]">${isEn ? 'No upcoming appointment scheduled yet.' : 'এখনো কোনো পরবর্তী অ্যাপয়েন্টমেন্ট নির্ধারিত নেই।'}</p>
          <button type="button" onclick="bookFollowupFromPortal()" class="apple-primary-btn px-4 py-2 text-xs font-bold cursor-pointer">
            ${isEn ? 'Book Next Follow-up Now' : 'পরবর্তী ফলো-আপ সিরিয়াল নিন'}
          </button>
        </div>
      `;
  }

  container.innerHTML = profileBanner + bodyHtml;
  renderIcons();
}

async function executeSearchSerial() {
  const input = document.getElementById('searchSerialInput');
  const container = document.getElementById('searchResultsContainer');
  const tabsBar = document.getElementById('portalTabsBar');
  const q = (input.value || '').trim();
  const isEn = currentLang === 'en';

  if (q.length < 4) {
    container.innerHTML = `<p class="text-xs text-rose-500 text-center py-3">${isEn ? 'Please enter at least 4 digits/characters.' : 'দয়া করে কমপক্ষে ৪টি সংখ্যা বা অক্ষর লিখুন।'}</p>`;
    return;
  }

  container.innerHTML = `<p class="text-xs text-[#6e857c] text-center py-4">${isEn ? 'Loading your records...' : 'আপনার রেকর্ড খোঁজা হচ্ছে...'}</p>`;

  try {
    const res = await fetch(`/api/patient-portal?q=${encodeURIComponent(q)}`);
    const data = await res.json();

    if (!data.success || (!data.appointments.length && !data.prescriptions.length && !data.caseHistory)) {
      if (tabsBar) tabsBar.classList.add('hidden');
      container.innerHTML = `<p class="text-xs text-[#6e857c] text-center py-5 bg-[#f4faf7] rounded-xl">${isEn ? 'No patient record found. Check your mobile number or serial code.' : 'কোনো রেকর্ড পাওয়া যায়নি। মোবাইল নম্বর বা সিরিয়াল কোড যাচাই করুন।'}</p>`;
      return;
    }

    portalDataCache = data;
    if (tabsBar) tabsBar.classList.remove('hidden');
    switchPortalTab(activePortalTab || 'bookings');
  } catch (err) {
    console.error('Portal lookup error:', err);
    container.innerHTML = `<p class="text-xs text-rose-500 text-center py-3">${isEn ? 'Failed to load records.' : 'তথ্য লোড করতে সমস্যা হয়েছে।'}</p>`;
  }
}

// ==================== AI CLINIC ASSISTANT CHATBOT ====================
function toggleChatbot() {
  const win = document.getElementById('clinicChatWindow');
  if (!win) return;
  win.classList.toggle('hidden');
  if (!win.classList.contains('hidden')) {
    const input = document.getElementById('chatInput');
    if (input) input.focus();
    renderIcons();
  }
}

function appendChatBubble(text, sender, suggestBooking = false) {
  const box = document.getElementById('chatMessagesBox');
  if (!box) return;
  const wrap = document.createElement('div');
  if (sender === 'user') {
    wrap.className = 'ml-auto max-w-[85%] bg-[#064e3b] text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 shadow-2xs leading-relaxed';
    wrap.textContent = text;
  } else {
    wrap.className = 'mr-auto max-w-[90%] bg-white border border-emerald-900/10 rounded-2xl rounded-tl-sm p-3 text-[#0f241d] shadow-2xs leading-relaxed space-y-2';
    const p = document.createElement('p');
    p.style.whiteSpace = 'pre-line';
    p.textContent = text;
    wrap.appendChild(p);
    if (suggestBooking) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-3 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold cursor-pointer hover:bg-emerald-700 transition';
      btn.textContent = currentLang === 'en' ? '📅 Book Serial Now' : '📅 এখনই সিরিয়াল নিন';
      btn.onclick = () => {
        toggleChatbot();
        const form = document.getElementById('bookingFormSection');
        if (form) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      wrap.appendChild(btn);
    }
  }
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
}

function sendQuickChat(text) {
  const input = document.getElementById('chatInput');
  if (input) input.value = text;
  sendChatMessage();
}

function sendQuickChatChip(btn) {
  if (!btn) return;
  const q = currentLang === 'en'
    ? (btn.getAttribute('data-q-en') || btn.getAttribute('data-q-bn'))
    : (btn.getAttribute('data-q-bn') || btn.getAttribute('data-q-en'));
  if (q) sendQuickChat(q);
}

async function sendChatMessage(event) {
  if (event) event.preventDefault();
  const input = document.getElementById('chatInput');
  const sendBtn = document.getElementById('chatSendBtn');
  if (!input) return;

  const text = input.value.trim();
  if (!text) return;

  appendChatBubble(text, 'user');
  input.value = '';
  if (sendBtn) sendBtn.disabled = true;

  try {
    const res = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, lang: currentLang })
    });
    const data = await res.json();
    if (data.success && data.reply) {
      appendChatBubble(data.reply, 'bot', Boolean(data.suggestBooking));
    } else {
      appendChatBubble(currentLang === 'en' ? 'Sorry, please try again or call our helpline.' : 'দুঃখিত, অনুগ্রহ করে আবার চেষ্টা করুন অথবা হেল্পলাইনে কল করুন।', 'bot');
    }
  } catch (err) {
    appendChatBubble(currentLang === 'en' ? 'Connection issue. Please call 01719-158085.' : 'সংযোগে সমস্যা হয়েছে। জরুরি প্রয়োজনে 01719-158085 নম্বরে কল করুন।', 'bot');
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
}

// Doctor Lightbox Popup Functions
function openDoctorLightbox() {
  const modal = document.getElementById('doctorLightboxModal');
  const content = document.getElementById('doctorLightboxContent');
  if (modal) {
    modal.classList.remove('hidden');
    setTimeout(() => {
      if (content) {
        content.classList.remove('scale-95');
        content.classList.add('scale-100');
      }
    }, 10);
    renderIcons();
  }
}

function closeDoctorLightbox() {
  const modal = document.getElementById('doctorLightboxModal');
  const content = document.getElementById('doctorLightboxContent');
  if (content) {
    content.classList.remove('scale-100');
    content.classList.add('scale-95');
  }
  setTimeout(() => {
    if (modal) {
      modal.classList.add('hidden');
    }
  }, 150);
}

// Clinic Lightbox Popup Functions
function openClinicLightbox() {
  const modal = document.getElementById('clinicLightboxModal');
  const content = document.getElementById('clinicLightboxContent');
  if (modal) {
    modal.classList.remove('hidden');
    setTimeout(() => {
      if (content) {
        content.classList.remove('scale-95');
        content.classList.add('scale-100');
      }
    }, 10);
    renderIcons();
  }
}

function closeClinicLightbox() {
  const modal = document.getElementById('clinicLightboxModal');
  const content = document.getElementById('clinicLightboxContent');
  if (content) {
    content.classList.remove('scale-100');
    content.classList.add('scale-95');
  }
  setTimeout(() => {
    if (modal) {
      modal.classList.add('hidden');
    }
  }, 150);
}

// Global Escape Key Listener
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeDoctorLightbox();
    closeClinicLightbox();
    closeSuccessModal();
    closeSearchModal();
  }
});

// ==================== BILINGUAL SWITCHER (BN / EN) ====================
function setLanguage(lang) {
  currentLang = lang === 'en' ? 'en' : 'bn';
  localStorage.setItem('chishtia_lang', currentLang);
  document.documentElement.lang = currentLang;

  const btnBn = document.getElementById('langBtnBn');
  const btnEn = document.getElementById('langBtnEn');
  if (btnBn && btnEn) {
    if (currentLang === 'bn') {
      btnBn.className = 'notranslate px-2.5 py-1 text-[11px] font-bold rounded-full bg-white text-[#1d1d1f] shadow-sm transition cursor-pointer';
      btnEn.className = 'notranslate px-2.5 py-1 text-[11px] font-semibold rounded-full text-[#6e6e73] hover:text-[#1d1d1f] transition cursor-pointer';
    } else {
      btnEn.className = 'notranslate px-2.5 py-1 text-[11px] font-bold rounded-full bg-white text-[#1d1d1f] shadow-sm transition cursor-pointer';
      btnBn.className = 'notranslate px-2.5 py-1 text-[11px] font-semibold rounded-full text-[#6e6e73] hover:text-[#1d1d1f] transition cursor-pointer';
    }
  }

  document.querySelectorAll('[data-bn][data-en]').forEach(el => {
    el.textContent = currentLang === 'en' ? el.getAttribute('data-en') : el.getAttribute('data-bn');
  });

  document.querySelectorAll('[data-ph-bn][data-ph-en]').forEach(el => {
    el.placeholder = currentLang === 'en' ? el.getAttribute('data-ph-en') : el.getAttribute('data-ph-bn');
  });

  // Update date label, slots notice & chips, clinic info, queue, and summary
  const dateInput = document.getElementById('appointmentDate');
  const humanDateEl = document.getElementById('selectedDateHuman');
  if (dateInput && dateInput.value && humanDateEl) {
    humanDateEl.textContent = formatBanglaDate(dateInput.value);
  }

  if (lastLoadedSlots && lastLoadedSlots.length > 0) {
    renderVisualSlotChips(lastLoadedSlots);
    const availableCount = lastLoadedSlots.filter(s => s.available && (s.capacity - s.booked) > 0).length;
    const notice = document.getElementById('slotNotice');
    if (notice) {
      if (availableCount > 0) {
        notice.textContent = currentLang === 'en'
          ? `✓ ${availableCount} time slots open for booking`
          : `✓ ${availableCount}টি সময় স্লট বুকিংয়ের জন্য উন্মুক্ত রয়েছে`;
      } else {
        notice.textContent = currentLang === 'en'
          ? '⚠️ All slots booked for this date. Please select another date.'
          : '⚠️ এই তারিখের সব স্লট বুকড্ হয়েছে। অন্য তারিখ নির্বাচন করুন।';
      }
    }
  }

  if (clinicInfo && Object.keys(clinicInfo).length > 0) {
    updateClinicUI(clinicInfo);
  }
  renderQueueStatus();
  updateLiveSummary();
}

// ==================== LIVE CHAMBER QUEUE STATUS ====================
async function loadQueueStatus() {
  try {
    const res = await fetch(`/api/queue-status?t=${Date.now()}`, { cache: 'no-store' });
    const data = await res.json();
    if (data.success) {
      queueStatus = data;
      renderQueueStatus();
    }
  } catch (err) {
    console.error('Failed to load queue status:', err);
  }
}

function renderQueueStatus() {
  const topEl = document.getElementById('liveQueueText');
  const formEl = document.getElementById('formQueueBadgeText');
  if (!queueStatus) return;

  const total = queueStatus.totalBooked || 0;
  const current = queueStatus.currentSerial || 0;
  const wait = queueStatus.estimatedWaitMinutes || 0;

  if (currentLang === 'en') {
    const topMsg = total === 0
      ? 'Today: 0 booked • Walk-in / Instant slot open'
      : `Today: ${total} booked • Next Serial #${current} • Wait ~${wait}m`;
    if (topEl) topEl.textContent = topMsg;
    if (formEl) formEl.textContent = total === 0 ? 'Queue: Open Now' : `Queue: #${current} (~${wait}m wait)`;
  } else {
    const topMsg = total === 0
      ? 'আজকের সিরিয়াল: ০ জন • এখনই দ্রুত ভিজিট সম্ভব'
      : `আজকের সিরিয়াল: ${total} জন • পরবর্তী #${current} • অপেক্ষা ~${wait} মি.`;
    if (topEl) topEl.textContent = topMsg;
    if (formEl) formEl.textContent = total === 0 ? 'আজকের কিউ: এখনই ফাঁকা' : `চলমান কিউ: #${current} (~${wait} মি.)`;
  }
}

// ==================== TREATMENT CARD AUTO-SELECT ====================
function selectTreatmentAndScroll(symptomTag) {
  const formSection = document.getElementById('bookingFormSection');
  const textarea = document.getElementById('symptoms');

  if (formSection) {
    formSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (textarea) {
    const buttons = Array.from(document.querySelectorAll('#appointmentForm button.badge-btn'));
    const matchingBtn = buttons.find(b => (b.getAttribute('onclick') || '').includes(symptomTag));

    if (!textarea.value.includes(symptomTag)) {
      if (matchingBtn) {
        toggleSymptomTag(symptomTag, matchingBtn);
      } else {
        textarea.value = textarea.value.trim() ? `${textarea.value.trim()}, ${symptomTag}` : symptomTag;
      }
    }
    setTimeout(() => textarea.focus({ preventScroll: true }), 450);
  }

  updateStepProgress();
  showToast(currentLang === 'en' ? `Added: ${symptomTag}` : `লক্ষণ যুক্ত হয়েছে: ${symptomTag}`);
}

// ==================== DYNAMIC 4-STEP PROGRESS TRACKER ====================
function updateStepProgress() {
  const dateVal = (document.getElementById('appointmentDate') || {}).value || '';
  const slotVal = selectedSlotValue || (document.getElementById('timeSlot') || {}).value || '';
  const nameVal = ((document.getElementById('patientName') || {}).value || '').trim();
  const phoneVal = ((document.getElementById('phone') || {}).value || '').trim();
  const ageVal = ((document.getElementById('age') || {}).value || '').trim();
  const symptomsVal = ((document.getElementById('symptoms') || {}).value || '').trim();
  const trxVal = ((document.getElementById('paymentTrxId') || {}).value || '').trim();
  const payPhoneVal = ((document.getElementById('paymentPhone') || {}).value || '').trim();

  const step1Done = Boolean(dateVal && slotVal);
  const step2Done = Boolean(nameVal.length >= 2 && phoneVal.length >= 6 && ageVal);
  const step3Done = Boolean(symptomsVal.length >= 2);
  const paymentReady = currentPaymentMethod === 'Cash at Clinic' || Boolean(trxVal && payPhoneVal);
  const step4Done = step1Done && step2Done && step3Done && paymentReady;

  const doneStates = [step1Done, step2Done, step3Done, step4Done];
  let activeIndex = doneStates.findIndex(done => !done);
  if (activeIndex === -1) activeIndex = 3;

  const bengaliNums = ['১', '২', '৩', '৪'];

  for (let i = 0; i < 4; i++) {
    const pill = document.getElementById(`stepPill${i + 1}`);
    const dot = document.getElementById(`stepDot${i + 1}`);
    if (!pill || !dot) continue;

    if (doneStates[i]) {
      pill.className = 'flex flex-col sm:flex-row items-center justify-center gap-1.5 text-xs font-bold text-emerald-700 transition-all';
      dot.className = 'w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[11px] font-bold shadow-sm transition-all';
      dot.textContent = '✓';
    } else if (i === activeIndex) {
      pill.className = 'flex flex-col sm:flex-row items-center justify-center gap-1.5 text-xs font-bold text-[#1d1d1f] transition-all';
      dot.className = 'w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[11px] font-bold ring-4 ring-emerald-500/20 transition-all';
      dot.textContent = bengaliNums[i];
    } else {
      pill.className = 'flex flex-col sm:flex-row items-center justify-center gap-1.5 text-xs font-medium text-[#6e6e73] transition-all';
      dot.className = 'w-6 h-6 rounded-full bg-black/[0.07] text-[#1d1d1f] flex items-center justify-center text-[11px] font-semibold transition-all';
      dot.textContent = bengaliNums[i];
    }
  }
}

// ==================== FAQ ACCORDION TOGGLE ====================
function toggleFaq(btn) {
  const item = btn ? btn.closest('.faq-item') : null;
  if (!item) return;
  item.classList.toggle('open');
}

// On Page Load
document.addEventListener('DOMContentLoaded', () => {
  setLanguage(currentLang);
  Promise.all([loadClinicInfo(), loadQueueStatus(), initDatePicker()]).finally(() => {
    updateLiveSummary();
    updateStepProgress();
    renderIcons();
  });

  // Bind live progress updates to form inputs
  ['appointmentDate', 'patientName', 'phone', 'age', 'symptoms', 'paymentTrxId', 'paymentPhone'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', updateStepProgress);
      el.addEventListener('change', updateStepProgress);
    }
  });

  // Periodic refresh of live chamber queue every 60 seconds
  setInterval(loadQueueStatus, 60000);
});