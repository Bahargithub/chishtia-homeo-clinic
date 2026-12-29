require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

let db;
try {
  db = require('./services/db');
} catch (err) {
  try {
    db = require('./db');
  } catch (e) {
    throw err;
  }
}

let telegramService;
try {
  telegramService = require('./services/telegram');
} catch (err) {
  try {
    telegramService = require('./telegram');
  } catch (e) {
    throw err;
  }
}

const app = express();
const PORT = process.env.PORT || 3000;

// Setup upload directory
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer storage for prescriptions/reports
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `rx-${Date.now()}-${Math.round(Math.random() * 1E4)}${ext}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf|webp/;
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.test(ext)) {
      cb(null, true);
    } else {
      cb(new Error('শুধুমাত্র JPG, PNG বা PDF ফাইল আপলোড করা যাবে।'));
    }
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public'), {
  dotfiles: 'allow',
  maxAge: '1d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));
app.use('/uploads', express.static(uploadDir, { dotfiles: 'allow', maxAge: '7d' }));

function getExpectedAdminPassword(settings) {
  return settings.adminPassword || process.env.ADMIN_PASSWORD || 'admin123';
}

// Admin authentication middleware
const adminAuth = (req, res, next) => {
  const settings = db.getSettings();
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  const expected = getExpectedAdminPassword(settings);

  if (token && token === expected) {
    return next();
  }
  return res.status(401).json({ success: false, message: 'অননুমোদিত প্রবেশাধিকার (Unauthorized)' });
};

// ==================== PUBLIC API ROUTES ====================

// 1. Get Clinic Public Info
app.get('/api/clinic-info', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const settings = db.getSettings();
  const feeNew = settings.consultationFeeNew || '৫০০';
  const feeOld = settings.consultationFeeOld || '৩০০';
  const consultationFee = `নতুন রোগী: ${feeNew}/- টাকা | পুরাতন রোগী: ${feeOld}/- টাকা`;

  res.json({
    success: true,
    data: {
      clinicName: settings.clinicName,
      clinicSubtitle: settings.clinicSubtitle,
      clinicTagline: settings.clinicTagline || '',
      doctorName: settings.doctorName,
      doctorDegree: settings.doctorDegree,
      doctorTitle: settings.doctorTitle || 'কনসালট্যান্ট হোমিওপ্যাথ',
      doctorRegNo: settings.doctorRegNo,
      phone: settings.phone,
      phoneSecondary: settings.phoneSecondary || '',
      whatsapp: settings.whatsapp,
      email: settings.email,
      address: settings.address,
      visitingHours: settings.visitingHours,
      residenceHours: settings.residenceHours || 'বাসা: প্রতিদিন সকাল ৭:০০ টা থেকে ১০:০০ টা',
      consultationFee,
      consultationFeeNew: feeNew,
      consultationFeeOld: feeOld,
      bkashNumber: settings.bkashNumber || '01719-158085',
      nagadNumber: settings.nagadNumber || '01719-158085',
      rocketNumber: settings.rocketNumber || settings.bkashNumber || '01719-158085',
      onlineGatewayLink: settings.onlineGatewayLink || '',
      googleMapsUrl: settings.googleMapsUrl || 'https://share.google/cRIXUYwYKYjnFR1Zf',
      googleBusinessProfileUrl: settings.googleBusinessProfileUrl || 'https://share.google/cRIXUYwYKYjnFR1Zf',
      googleMapsEmbedUrl: settings.googleMapsEmbedUrl || 'https://maps.google.com/maps?q=22.390062,91.8089465&z=17&output=embed',
      slots: settings.slots
    }
  });
});

// 2. Get Available Time Slots for a Date
app.get('/api/slots', (req, res) => {
  const { date } = req.query;
  if (!date) {
    return res.status(400).json({ success: false, message: 'তারিখ নির্বাচন আবশ্যক।' });
  }
  const availability = db.getSlotAvailability(date);
  res.json({ success: true, date, slots: availability });
});

// 2b. Get Today's Live Chamber Queue Status
app.get('/api/queue-status', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const todayDhaka = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const targetDate = req.query.date || todayDhaka;
  const appointments = db.getAppointments().filter(
    a => a.appointmentDate === targetDate && a.status !== 'Cancelled'
  );

  const completed = appointments.filter(a => a.status === 'Completed');
  const waiting = appointments.filter(a => a.status === 'Pending' || a.status === 'Confirmed');
  const waitingSerials = waiting.map(a => Number(a.serialNumber) || 0).filter(n => n > 0);
  const completedSerials = completed.map(a => Number(a.serialNumber) || 0).filter(n => n > 0);

  const currentSerial = waitingSerials.length > 0
    ? Math.min(...waitingSerials)
    : (completedSerials.length > 0 ? Math.max(...completedSerials) : 0);

  res.json({
    success: true,
    date: targetDate,
    totalBooked: appointments.length,
    completedCount: completed.length,
    waitingCount: waiting.length,
    currentSerial,
    estimatedWaitMinutes: waiting.length * 10
  });
});

// 3. Create a New Appointment
app.post('/api/appointments', (req, res) => {
  upload.single('prescription')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({
        success: false,
        message: uploadErr.message || 'ফাইল আপলোড করতে সমস্যা হয়েছে (সর্বোচ্চ ৫ মেগাবাইট JPG/PNG/PDF)।'
      });
    }
    try {
      const {
        patientName,
        phone,
        age,
        gender,
        address,
        patientType,
        appointmentDate,
        timeSlot,
        symptoms,
        duration,
        pastHistory,
        paymentMethod,
        paymentChannel,
        paymentTrxId,
        paymentPhone
      } = req.body;

      // Validation
      if (!patientName || !phone || !appointmentDate || !timeSlot || !symptoms) {
        return res.status(400).json({
          success: false,
          message: 'রোগীর নাম, মোবাইল নম্বর, তারিখ, সময় এবং লক্ষণসমূহ সঠিকভাবে পূরণ করুন।'
        });
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
        return res.status(400).json({
          success: false,
          message: 'সঠিক তারিখ (YYYY-MM-DD) নির্বাচন করুন।'
        });
      }

      const todayDhaka = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      if (appointmentDate < todayDhaka) {
        return res.status(400).json({
          success: false,
          message: 'পূর্বের তারিখে অ্যাপয়েন্টমেন্ট নেওয়া যাবে না। আজ বা পরবর্তী তারিখ বেছে নিন।'
        });
      }

      const cleanPhone = phone.replace(/[\s-]/g, '');
      if (!/^(\+88)?01[3-9]\d{8}$/.test(cleanPhone)) {
        return res.status(400).json({
          success: false,
          message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01719158085)।'
        });
      }

      // Check slot availability
      const slots = db.getSlotAvailability(appointmentDate);
      const chosenSlot = slots.find(s => s.slot === timeSlot);
      if (!chosenSlot) {
        return res.status(400).json({
          success: false,
          message: 'নির্বাচিত সময় স্লটটি বৈধ নয়। তালিকা থেকে একটি স্লট বেছে নিন।'
        });
      }
      if (!chosenSlot.available) {
        return res.status(400).json({
          success: false,
          message: 'দুঃখিত, এই সময় স্লটটি পূর্ণ হয়ে গেছে। অনুগ্রহ করে অন্য সময় বেছে নিন।'
        });
      }

      const prescriptionFile = req.file ? req.file.filename : null;
      const parsedAge = age ? parseInt(age, 10) : NaN;

      const appointmentData = {
        patientName: patientName.trim(),
        phone: cleanPhone,
        age: Number.isFinite(parsedAge) && parsedAge > 0 ? parsedAge : 'অজানা',
        gender: gender || 'উভয়',
        address: address ? address.trim() : '',
        patientType: patientType || 'নতুন রোগী',
        appointmentDate,
        timeSlot,
        symptoms: symptoms.trim(),
        duration: duration ? duration.trim() : '',
        pastHistory: pastHistory ? pastHistory.trim() : '',
        prescriptionFile,
        paymentMethod: paymentMethod || 'Cash at Clinic',
        paymentChannel: paymentChannel ? paymentChannel.trim() : '',
        paymentTrxId: paymentTrxId ? paymentTrxId.trim() : '',
        paymentPhone: paymentPhone ? paymentPhone.trim() : ''
      };

      // Save to Database
      const savedAppointment = db.addAppointment(appointmentData);
      const clinicSettings = db.getSettings();

      // Send Telegram Notification asynchronously
      let telegramResult = null;
      try {
        telegramResult = await telegramService.sendAppointmentAlert(savedAppointment, clinicSettings);
      } catch (tgErr) {
        console.error('[Telegram notification failed]', tgErr);
      }

      res.json({
        success: true,
        message: 'আপনার অ্যাপয়েন্টমেন্ট সফলভাবে গৃহীত হয়েছে!',
        appointment: savedAppointment,
        telegramNotification: telegramResult
      });
    } catch (error) {
      console.error('Error creating appointment:', error);
      res.status(500).json({ success: false, message: 'সার্ভারে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।' });
    }
  });
});

// 4. Get Appointment by ID (For Receipt / Token view)
app.get('/api/appointment/:id', (req, res) => {
  const appointment = db.getAppointmentById(req.params.id);
  if (!appointment) {
    return res.status(404).json({ success: false, message: 'অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।' });
  }
  const settings = db.getSettings();
  res.json({
    success: true,
    appointment,
    clinic: {
      clinicName: settings.clinicName,
      clinicSubtitle: settings.clinicSubtitle,
      clinicTagline: settings.clinicTagline || '',
      doctorName: settings.doctorName,
      doctorDegree: settings.doctorDegree,
      doctorTitle: settings.doctorTitle || 'কনসালট্যান্ট হোমিওপ্যাথ',
      doctorRegNo: settings.doctorRegNo,
      phone: settings.phone,
      phoneSecondary: settings.phoneSecondary,
      address: settings.address,
      visitingHours: settings.visitingHours,
      residenceHours: settings.residenceHours || '',
      consultationFee: settings.consultationFee,
      bkashNumber: settings.bkashNumber,
      nagadNumber: settings.nagadNumber
    }
  });
});

// 4b. Search Appointments by Phone or Serial ID (For Patients)
app.get('/api/search-appointments', (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q || q.length < 3) {
    return res.status(400).json({ success: false, message: 'কমপক্ষে ৩টি সংখ্যা বা অক্ষর লিখুন।' });
  }
  const cleanQ = q.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const allAppointments = db.getAppointments();
  const matched = allAppointments.filter(a => {
    const cleanId = (a.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const cleanPhone = (a.phone || '').replace(/[^0-9]/g, '');
    const cleanPayPhone = (a.paymentPhone || '').replace(/[^0-9]/g, '');
    return cleanId.includes(cleanQ) || cleanPhone.includes(cleanQ) || cleanPayPhone.includes(cleanQ);
  }).slice(0, 5);

  res.json({
    success: true,
    count: matched.length,
    results: matched.map(a => {
      const rx = db.getPrescriptionByAppointmentId(a.id) || db.getPrescriptionById(a.id);
      return {
        id: a.id,
        patientName: a.patientName,
        appointmentDate: a.appointmentDate,
        timeSlot: a.timeSlot,
        status: a.status || 'Pending',
        paymentMethod: a.paymentMethod,
        paymentStatus: a.paymentStatus,
        receiptUrl: `/receipt/${a.id}`,
        hasPrescription: !!rx,
        prescriptionUrl: rx ? `/prescription/${rx.id}` : null
      };
    })
  });
});

// 4c. Patient Self-Service Portal (Bookings, Prescriptions, Case History & Next Follow-up)
app.get('/api/patient-portal', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const q = (req.query.q || '').trim();
  if (!q || q.length < 4) {
    return res.status(400).json({
      success: false,
      message: 'অনুগ্রহ করে আপনার ১১ ডিজিটের মোবাইল নম্বর অথবা সিরিয়াল কোড লিখুন।'
    });
  }
  const portal = db.getPatientPortalData(q);
  res.json({
    success: true,
    ...portal
  });
});

// 4d. AI Clinic Assistant Chatbot (Informational Only - Not a Substitute for Doctor)
app.post('/api/assistant', async (req, res) => {
  const { message = '', lang = 'bn' } = req.body || {};
  const q = String(message).trim();
  const isEn = lang === 'en';

  if (!q) {
    return res.status(400).json({
      success: false,
      message: isEn ? 'Please enter your question.' : 'অনুগ্রহ করে আপনার প্রশ্ন লিখুন।'
    });
  }

  const settings = db.getSettings();
  const feeNew = settings.consultationFeeNew || '৫০০';
  const feeOld = settings.consultationFeeOld || '৩০০';
  const todayDhaka = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const slotsToday = db.getSlotAvailability(todayDhaka);
  const openSlots = slotsToday.filter(s => s.available).length;
  const clinicName = settings.clinicName || 'চিশতিয়া হোমিও ক্লিনিক';
  const doctorName = settings.doctorName || 'ডাঃ মোঃ আলাউদ্দীন';
  const doctorDegree = settings.doctorDegree || 'বি.এ., ডি.এইচ.এম.এস (বি.এইচ.বি) ঢাকা';
  const doctorRegNo = settings.doctorRegNo || 'গভঃ রেজিস্টার্ড চিকিৎসক নং-২২৯৩৭';
  const address = settings.address || 'বায়েজিদ আবাসিক রোড, ১নং গলি, আলো হক মঞ্জিল, বায়েজিদ বোস্তামী, চট্টগ্রাম';
  const hours = settings.visitingHours || 'অফিস: প্রতিদিন বিকাল ৪:০০ টা থেকে রাত ১০:০০ টা';
  const resHours = settings.residenceHours || 'বাসা: প্রতিদিন সকাল ৭:০০ টা থেকে ১০:০০ টা';
  const phone = settings.phone || '01719-158085';
  const phone2 = settings.phoneSecondary || '01619-158085';
  const bkash = settings.bkashNumber || phone;
  const nagad = settings.nagadNumber || phone;
  const rocket = settings.rocketNumber || bkash;

  const disclaimer = isEn
    ? 'Note: This AI assistant provides general clinic & homeopathy info only and is not a substitute for professional medical advice from Dr. Muhammad Alauddin.'
    : 'দ্রষ্টব্য: এই AI চ্যাটবট শুধুমাত্র সাধারণ ক্লিনিক ও হোমিওপ্যাথি তথ্যের জন্য; এটি সরাসরি চিকিৎসকের পরামর্শের বিকল্প নয়।';

  // Optional Gemini API integration if GEMINI_API_KEY is configured in .env
  if (process.env.GEMINI_API_KEY) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const sysPrompt = `You are the polite informational assistant for ${clinicName} (${doctorName}, ${doctorDegree}, ${doctorRegNo}). Office Address: ${address}. Hours: ${hours}; ${resHours}. Fees: New ${feeNew} BDT, Follow-up ${feeOld} BDT. Phones: ${phone}, ${phone2}. Payments: Cash at clinic, bKash (${bkash}), Nagad (${nagad}), Rocket (${rocket}). Open slots today: ${openSlots}. Answer concisely in ${isEn ? 'English' : 'Bengali'}. NEVER prescribe specific medicines or diagnose diseases. Always advise consulting ${doctorName} directly for medical decisions.`;
      const apiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${sysPrompt}\n\nPatient Question: ${q}` }] }]
        })
      });
      if (apiRes.ok) {
        const aiData = await apiRes.json();
        const aiText = aiData?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (aiText) {
          return res.json({ success: true, reply: aiText.trim(), disclaimer, suggestBooking: true });
        }
      }
    } catch (e) {
      console.warn('[Assistant Gemini fallback]', e.message);
    } finally {
      clearTimeout(timer);
    }
  }

  // Fast deterministic clinic knowledge engine
  const lower = q.toLowerCase();
  let reply = '';
  let suggestBooking = false;

  if (/(সময়|কখন|খোলা|বন্ধ|বাসা|সকাল|বিকাল|time|hour|open|schedule|close|আজ|morning|evening)/i.test(lower)) {
    reply = isEn
      ? `🕒 ${clinicName} Visiting Hours:\n• Office (Chamber): Daily 4:00 PM – 10:00 PM\n• Residence (Morning): Daily 7:00 AM – 10:00 AM\nToday (${todayDhaka}) ${openSlots} time slot(s) are open for online booking.`
      : `🕒 ${clinicName}-এ সাক্ষাতের সময়সূচি:\n• অফিস (চেম্বার): প্রতিদিন বিকাল ৪:০০ টা থেকে রাত ১০:০০ টা\n• বাসা (সকাল): প্রতিদিন সকাল ৭:০০ টা থেকে ১০:০০ টা\nআজ (${todayDhaka}) অনলাইন বুকিংয়ের জন্য ${openSlots}টি সময় স্লট খালি আছে।`;
    suggestBooking = true;
  } else if (/(ফি|টাকা|খরচ|ভিজিট|fee|cost|price|charge|payment|বিকাশ|নগদ|রকেট|bkash|nagad|rocket|কার্ড|card)/i.test(lower)) {
    reply = isEn
      ? `💳 Consultation Fee — New Patient: ${feeNew}/- BDT | Follow-up: ${feeOld}/- BDT.\nYou can pay Cash at Clinic (free booking) or online via bKash (${bkash}), Nagad (${nagad}), or Rocket (${rocket}).`
      : `💳 পরামর্শ ফি — নতুন রোগী: ${feeNew}/- টাকা | পুরাতন/ফলো-আপ রোগী: ${feeOld}/- টাকা।\nআপনি ক্লিনিকে এসে নগদ (Cash) অথবা বিকাশ (${bkash}), নগদ (${nagad}), রকেট (${rocket}) ও অনলাইন পেমেন্টের মাধ্যমে ফি পরিশোধ করতে পারেন।`;
    suggestBooking = true;
  } else if (/(সিরিয়াল|বুকিং|বুক|অ্যাপয়েন্টমেন্ট|serial|book|appointment|token|স্লিপ|প্রেসক্রিপশন|prescription|history)/i.test(lower)) {
    reply = isEn
      ? `📅 Booking is easy: choose your date & time slot in Step 1, enter patient details in Step 2, add symptoms in Step 3, and submit! To view previous bookings, prescriptions, or treatment history, open "Patient Portal" in the top bar.`
      : `📅 সিরিয়াল বুকিং খুবই সহজ: ফর্মের ১নং ধাপে তারিখ ও স্লট, ২নং ধাপে নাম-মোবাইল, ৩নং ধাপে লক্ষণ লিখে সাবমিট করুন। আর আপনার আগের বুকিং, প্রেসক্রিপশন, চিকিৎসার ইতিহাস ও পরবর্তী ফলো-আপ দেখতে উপরের "রোগী পোর্টাল" বাটনে ক্লিক করুন।`;
    suggestBooking = true;
  } else if (/(নিয়ম|খাবার|সতর্ক|পেঁয়াজ|রসুন|ওষুধ|medicine|rule|precaution|eat|avoid)/i.test(lower)) {
    reply = isEn
      ? `🌿 General Homeopathic Precautions: Avoid raw onion, garlic, coffee, menthol toothpaste, or tobacco 30 minutes before and after taking medicine. Keep medicines away from strong odors and direct sunlight.`
      : `🌿 হোমিওপ্যাথিক ওষুধ সেবনের সাধারণ নিয়ম: ওষুধ খাওয়ার ৩০ মিনিট আগে ও পরে কাঁচা পেঁয়াজ, রসুন, কফি, মেনথলযুক্ত টুথপেস্ট বা তামাক পরিহার করুন। ওষুধের শিশি রোদ ও তীব্র গন্ধ থেকে দূরে রাখুন।`;
  } else if (/(ঠিকানা|কোথায়|লোকেশন|ম্যাপ|চট্টগ্রাম|বায়েজিদ|address|location|map|direction|যোগাযোগ|নম্বর|ফোন|phone|whatsapp|ডাক্তার|ডিগ্রী|রেজি)/i.test(lower)) {
    reply = isEn
      ? `📍 ${clinicName} — Dr. Muhammad Alauddin (${doctorRegNo})\nAddress: Bayezid Residential Road, Lane 1, Alo Haque Manzil, Bayezid Bostami, Chattogram.\nOffice: 4:00 PM – 10:00 PM | Residence: 7:00 AM – 10:00 AM\nMobile: ${phone}, ${phone2}`
      : `📍 ${clinicName} — ${doctorName} (${doctorDegree}, ${doctorRegNo})\nঅফিস ঠিকানা: ${address}\n${hours} | ${resHours}\nহেল্পলাইন: ${phone}, ${phone2}`;
  } else if (/(রোগ|ব্যথা|জ্বর|কাশি|হাঁপানি|চর্ম|একজিমা|গ্যাস্ট্রিক|মাইগ্রেন|পাইলস|বাত|এলার্জি|ওষুধ কি|medicine name|dose|pain|fever|asthma|skin|gastric)/i.test(lower)) {
    reply = isEn
      ? `🩺 In homeopathy, remedies are selected individually based on full constitutional symptoms, thermal sensitivity, and case history—never a single generic pill. Please book an appointment so ${doctorName} can evaluate your case properly.`
      : `🩺 হোমিওপ্যাথিতে রোগীর সম্পূর্ণ শারীরিক ও ধাতুগত লক্ষণ, শীত-গরম কাতরতা ও কেস হিস্ট্রি বিশ্লেষণ করে সঠিক ওষুধ ও পটেন্সি নির্ধারণ করা হয়। সঠিক চিকিৎসার জন্য সরাসরি ${doctorName} সাহেবের পরামর্শ নিতে সিরিয়াল বুক করুন।`;
    suggestBooking = true;
  } else {
    reply = isEn
      ? `Hello! I can help you with visiting hours (Office: 4:00 PM–10:00 PM, Residence: 7:00 AM–10:00 AM), address (Bayezid Bostami, Chattogram), fees (New ${feeNew}/-, Old ${feeOld}/-), bKash/Nagad/Rocket payments, or finding your prescriptions in the Patient Portal.`
      : `আসসালামু আলাইকুম! আমি আপনাকে চেম্বারের সময়সূচি (${hours}; ${resHours}), ঠিকানা (${address}), ভিজিট ফি (নতুন ${feeNew}/-, পুরাতন ${feeOld}/-), বিকাশ/নগদ/রকেট পেমেন্ট এবং রোগী পোর্টালে প্রেসক্রিপশন ও ইতিহাস দেখার ব্যাপারে সাহায্য করতে পারি।`;
    suggestBooking = true;
  }

  res.json({ success: true, reply, disclaimer, suggestBooking });
});

// 5. Get Public Prescription by ID
app.get('/api/prescription/:id', (req, res) => {
  const prescription = db.getPrescriptionById(req.params.id);
  if (!prescription) {
    return res.status(404).json({ success: false, message: 'প্রেসক্রিপশন পাওয়া যায়নি।' });
  }
  const settings = db.getSettings();
  res.json({
    success: true,
    prescription,
    clinic: {
      clinicName: settings.clinicName,
      clinicSubtitle: settings.clinicSubtitle,
      clinicTagline: settings.clinicTagline || '',
      doctorName: settings.doctorName,
      doctorDegree: settings.doctorDegree,
      doctorTitle: settings.doctorTitle || 'কনসালট্যান্ট হোমিওপ্যাথ',
      doctorRegNo: settings.doctorRegNo || 'গভঃ রেজিস্টার্ড চিকিৎসক নং-২২৯৩৭',
      phone: settings.phone,
      phoneSecondary: settings.phoneSecondary,
      address: settings.address,
      visitingHours: settings.visitingHours,
      residenceHours: settings.residenceHours || ''
    }
  });
});

// ==================== ADMIN API ROUTES ====================

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  const settings = db.getSettings();
  const expected = getExpectedAdminPassword(settings);
  if (password && password === expected) {
    res.json({ success: true, token: expected, message: 'লগইন সফল হয়েছে।' });
  } else {
    res.status(401).json({ success: false, message: 'ভুল পাসওয়ার্ড! আবার চেষ্টা করুন।' });
  }
});

// Appointments Management
app.get('/api/admin/appointments', adminAuth, (req, res) => {
  const { date, status, search } = req.query;
  let appointments = db.getAppointments();

  if (date) {
    appointments = appointments.filter(a => a.appointmentDate === date);
  }
  if (status && status !== 'All') {
    appointments = appointments.filter(a => a.status === status);
  }
  if (search) {
    const q = search.toLowerCase();
    appointments = appointments.filter(a =>
      (a.patientName && a.patientName.toLowerCase().includes(q)) ||
      (a.phone && a.phone.includes(q)) ||
      (a.id && a.id.toLowerCase().includes(q))
    );
  }

  res.json({ success: true, appointments });
});

app.patch('/api/admin/appointment/:id', adminAuth, (req, res) => {
  const { status, notes, paymentStatus } = req.body;
  const updated = db.updateAppointmentStatus(req.params.id, status, notes, paymentStatus);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।' });
  }
  res.json({ success: true, appointment: updated });
});

app.delete('/api/admin/appointment/:id', adminAuth, (req, res) => {
  const success = db.deleteAppointment(req.params.id);
  if (!success) {
    return res.status(404).json({ success: false, message: 'অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।' });
  }
  res.json({ success: true, message: 'অ্যাপয়েন্টমেন্ট সফলভাবে মুছে ফেলা হয়েছে।' });
});

// ================= DIGITAL PRESCRIPTION API =================
app.get('/api/admin/prescriptions', adminAuth, (req, res) => {
  const prescriptions = db.getPrescriptions();
  res.json({ success: true, prescriptions });
});

app.post('/api/admin/prescriptions', adminAuth, (req, res) => {
  try {
    const prescription = db.savePrescription(req.body);
    res.json({ success: true, message: 'প্রেসক্রিপশন সফলভাবে সংরক্ষিত হয়েছে!', prescription });
  } catch (err) {
    res.status(500).json({ success: false, message: 'প্রেসক্রিপশন সংরক্ষণ ব্যর্থ হয়েছে।' });
  }
});

app.delete('/api/admin/prescription/:id', adminAuth, (req, res) => {
  const success = db.deletePrescription(req.params.id);
  if (!success) {
    return res.status(404).json({ success: false, message: 'প্রেসক্রিপশন পাওয়া যায়নি।' });
  }
  res.json({ success: true, message: 'প্রেসক্রিপশন মুছে ফেলা হয়েছে।' });
});

// ================= CONSTITUTIONAL CASE SHEET API =================
app.get('/api/admin/case/:phone', adminAuth, (req, res) => {
  const caseRecord = db.getCaseByPhone(req.params.phone);
  res.json({ success: true, caseRecord });
});

app.get('/api/admin/cases', adminAuth, (req, res) => {
  const cases = db.getAllCases();
  res.json({ success: true, cases });
});

app.post('/api/admin/case', adminAuth, (req, res) => {
  try {
    const saved = db.saveCase(req.body);
    res.json({ success: true, message: 'কেস টেকিং রেকর্ড সংরক্ষিত হয়েছে!', caseRecord: saved });
  } catch (err) {
    res.status(500).json({ success: false, message: 'কেস রেকর্ড সংরক্ষণ ব্যর্থ হয়েছে।' });
  }
});

// ================= MEDICINE INVENTORY API =================
app.get('/api/admin/inventory', adminAuth, (req, res) => {
  const inventory = db.getInventory();
  const alerts = db.getLowStockAlerts();
  res.json({ success: true, inventory, alerts });
});

app.post('/api/admin/inventory', adminAuth, (req, res) => {
  try {
    const { name, potency, type, stock, unit, minAlert } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'ওষুধের নাম আবশ্যক।' });
    const newMed = db.addMedicine({ name, potency, type, stock, unit, minAlert });
    res.json({ success: true, message: 'নতুন ওষুধ ইনভেন্টরিতে যোগ করা হয়েছে।', item: newMed });
  } catch (err) {
    res.status(500).json({ success: false, message: 'ইনভেন্টরিতে ওষুধ যোগ করতে ত্রুটি হয়েছে।' });
  }
});

app.patch('/api/admin/inventory/:id', adminAuth, (req, res) => {
  const updated = db.updateMedicine(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, message: 'ওষুধ পাওয়া যায়নি।' });
  res.json({ success: true, message: 'ওষুধের স্টক আপডেট করা হয়েছে।', item: updated });
});

app.delete('/api/admin/inventory/:id', adminAuth, (req, res) => {
  const success = db.deleteMedicine(req.params.id);
  if (!success) return res.status(404).json({ success: false, message: 'ওষুধ পাওয়া যায়নি।' });
  res.json({ success: true, message: 'ওষুধ মুছে ফেলা হয়েছে।' });
});

// ================= FOLLOW-UP REMINDERS API =================
app.get('/api/admin/followups', adminAuth, (req, res) => {
  const followups = db.getFollowups();
  res.json({ success: true, followups });
});

app.post('/api/admin/followup/remind/:id', adminAuth, async (req, res) => {
  const list = db.getFollowups();
  const item = list.find(f => f.id === req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'ফলো-আপ রেকর্ড পাওয়া যায়নি।' });

  const settings = db.getSettings();
  try {
    await telegramService.sendFollowupReminderAlert(item, settings);
    db.markFollowupSent(req.params.id);
    res.json({ success: true, message: 'টেলিগ্রামে ফলো-আপ রিমাইন্ডার পাঠানো হয়েছে এবং স্ট্যাটাস আপডেট হয়েছে।' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'রিমাইন্ডার পাঠাতে ব্যর্থ হয়েছে।' });
  }
});

app.delete('/api/admin/followup/:id', adminAuth, (req, res) => {
  const success = db.deleteFollowup(req.params.id);
  if (!success) return res.status(404).json({ success: false, message: 'ফলো-আপ পাওয়া যায়নি।' });
  res.json({ success: true, message: 'ফলো-আপ রেকর্ড মুছে ফেলা হয়েছে।' });
});

// Settings & Telegram
app.get('/api/admin/settings', adminAuth, (req, res) => {
  const settings = db.getSettings();
  res.json({ success: true, settings });
});

app.post('/api/admin/settings', adminAuth, (req, res) => {
  const current = db.getSettings();
  const payload = { ...req.body };
  const feeNew = (payload.consultationFeeNew ?? current.consultationFeeNew) || '৫০০';
  const feeOld = (payload.consultationFeeOld ?? current.consultationFeeOld) || '৩০০';
  payload.consultationFee = `নতুন রোগী: ${feeNew}/- টাকা | পুরাতন রোগী: ${feeOld}/- টাকা`;

  const updated = db.updateSettings(payload);
  res.json({ success: true, message: 'সেটিংস সফলভাবে সংরক্ষিত হয়েছে।', settings: updated });
});

app.post('/api/admin/test-telegram', adminAuth, async (req, res) => {
  const { token, chatId } = req.body;
  try {
    const result = await telegramService.testConnection(token, chatId);
    res.json({ success: true, message: 'টেলিগ্রামে টেস্ট মেসেজ সফলভাবে পাঠানো হয়েছে!', result });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// ================= SEO: ROBOTS.TXT & SITEMAP.XML =================
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  const host = `${req.protocol}://${req.get('host')}`;
  res.send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin/\nSitemap: ${host}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml');
  const host = `${req.protocol}://${req.get('host')}`;
  const today = new Date().toISOString().split('T')[0];
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${host}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`);
});

// ================= HTML ROUTES =================
const sendFileOptions = { dotfiles: 'allow' };

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'), sendFileOptions);
});

app.get(['/admin', '/admin/'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'), sendFileOptions);
});

app.get('/receipt/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'receipt.html'), sendFileOptions);
});

app.get('/prescription/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'prescription.html'), sendFileOptions);
});

// Start Server after initializing database (Supabase or Local JSON)
db.init().then(() => {
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`🌿 চিশতিয়া হোমিও ক্লিনিক - পূর্ণাঙ্গ হেলথকেয়ার সিস্টেম চালু!`);
    console.log(`📍 রোগী বুকিং পোর্টাল:  http://localhost:${PORT}`);
    console.log(`🔐 ডাক্তার এডমিন প্যানেল: http://localhost:${PORT}/admin`);
    console.log(`====================================================`);
  });
});
