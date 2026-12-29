const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const APPOINTMENTS_FILE = path.join(DATA_DIR, 'appointments.json');
const PRESCRIPTIONS_FILE = path.join(DATA_DIR, 'prescriptions.json');
const CASES_FILE = path.join(DATA_DIR, 'cases.json');
const INVENTORY_FILE = path.join(DATA_DIR, 'inventory.json');
const FOLLOWUPS_FILE = path.join(DATA_DIR, 'followups.json');

// Ensure data folder exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DEFAULT_SETTINGS = {
  clinicName: "চিশতিয়া হোমিও ক্লিনিক",
  clinicSubtitle: "এখানে লক্ষণ অনুসারে সকল প্রকার রোগের সু-চিকিৎসা করা হয়",
  clinicTagline: "সুস্থ দেহ, সুন্দর জীবন | প্রকৃতির ছোঁয়ায় সুস্থতার প্রত্যাশা",
  doctorName: "ডাঃ মোঃ আলাউদ্দীন",
  doctorDegree: "বি.এ., ডি.এইচ.এম.এস (বি.এইচ.বি) ঢাকা",
  doctorTitle: "কনসালট্যান্ট হোমিওপ্যাথ",
  doctorRegNo: "গভঃ রেজিস্টার্ড চিকিৎসক নং-২২৯৩৭",
  phone: "01719-158085",
  phoneSecondary: "01619-158085",
  whatsapp: "01719-158085",
  email: "chishtiahomeoclinic@gmail.com",
  address: "বায়েজিদ আবাসিক রোড, ১নং গলি, আলো হক মঞ্জিল, বায়েজিদ বোস্তামী, চট্টগ্রাম",
  visitingHours: "অফিস: প্রতিদিন বিকাল ৪:০০ টা থেকে রাত ১০:০০ টা",
  residenceHours: "বাসা: প্রতিদিন সকাল ৭:০০ টা থেকে ১০:০০ টা",
  consultationFee: "নতুন রোগী: ৫০০/- টাকা | পুরাতন রোগী: ৩০০/- টাকা",
  consultationFeeNew: "৫০০",
  consultationFeeOld: "৩০০",
  bkashNumber: "01719-158085",
  nagadNumber: "01719-158085",
  rocketNumber: "01719-158085",
  onlineGatewayLink: "",
  googleMapsUrl: "https://share.google/cRIXUYwYKYjnFR1Zf",
  googleBusinessProfileUrl: "https://share.google/cRIXUYwYKYjnFR1Zf",
  googleMapsEmbedUrl: "https://maps.google.com/maps?q=22.390062,91.8089465&z=17&output=embed",
  autoWhatsAppEnabled: true,
  smsApiKey: "",
  smsSenderId: "Chishtia",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID || "",
  telegramEnabled: true,
  maxPerSlot: 5,
  slots: [
    "07:00 AM - 08:00 AM",
    "08:00 AM - 09:00 AM",
    "09:00 AM - 10:00 AM",
    "04:00 PM - 05:00 PM",
    "05:00 PM - 06:00 PM",
    "06:00 PM - 07:00 PM",
    "07:00 PM - 08:00 PM",
    "08:00 PM - 09:00 PM",
    "09:00 PM - 10:00 PM"
  ],
  adminPassword: process.env.ADMIN_PASSWORD || "admin123"
};

// In-memory cache keyed by filePath to avoid redundant disk reads & JSON.parse
const jsonCache = new Map();

function getDhakaDateStr(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return target.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

const rawSupabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const dashboardMatch = /^https?:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i.exec(rawSupabaseUrl);
const SUPABASE_URL = dashboardMatch ? `https://${dashboardMatch[1]}.supabase.co` : rawSupabaseUrl;
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_KEY);

const FILE_KEY_MAP = new Map([
  [SETTINGS_FILE, 'settings'],
  [APPOINTMENTS_FILE, 'appointments'],
  [PRESCRIPTIONS_FILE, 'prescriptions'],
  [CASES_FILE, 'cases'],
  [INVENTORY_FILE, 'inventory'],
  [FOLLOWUPS_FILE, 'followups']
]);

async function fetchFromSupabase(key) {
  if (!HAS_SUPABASE) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/clinic_store?key=eq.${encodeURIComponent(key)}&select=data`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`
      }
    });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0 ? rows[0].data : null;
  } catch (err) {
    console.warn(`[Supabase] Failed to fetch ${key}:`, err.cause?.message || err.cause || err.message);
    return null;
  }
}

async function syncToSupabase(key, data) {
  if (!HAS_SUPABASE || !key) return;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/clinic_store?on_conflict=key`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify({
        key,
        data,
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) {
      const errText = await res.text();
      console.warn(`[Supabase] Sync failed for ${key}:`, errText);
    }
  } catch (err) {
    console.warn(`[Supabase] Sync error for ${key}:`, err.cause?.message || err.cause || err.message);
  }
}

function readJsonFile(filePath, defaultValue) {
  const cached = jsonCache.get(filePath);
  if (HAS_SUPABASE && cached && cached.fromSupabase) {
    return cached.data;
  }
  try {
    if (!fs.existsSync(filePath)) {
      writeJsonFile(filePath, defaultValue);
      return structuredClone(defaultValue);
    }
    const stat = fs.statSync(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.data;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    jsonCache.set(filePath, { mtimeMs: stat.mtimeMs, data: parsed, fromSupabase: Boolean(cached && cached.fromSupabase) });
    return parsed;
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return structuredClone(defaultValue);
  }
}

function writeJsonFile(filePath, data) {
  const key = FILE_KEY_MAP.get(filePath);
  if (HAS_SUPABASE && key) {
    jsonCache.set(filePath, { mtimeMs: Date.now(), data, fromSupabase: true });
    syncToSupabase(key, data);
  }
  try {
    const tmpPath = `${filePath}.tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
    const stat = fs.statSync(filePath);
    jsonCache.set(filePath, { mtimeMs: stat.mtimeMs, data, fromSupabase: HAS_SUPABASE });
    return true;
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err);
    return HAS_SUPABASE;
  }
}

const db = {
  async init() {
    if (!HAS_SUPABASE) {
      console.log('📁 Database mode: Local JSON files (data/*.json)');
      return;
    }
    console.log('☁️  Database mode: Supabase Cloud Persistence');
    const defaults = new Map([
      [SETTINGS_FILE, DEFAULT_SETTINGS],
      [APPOINTMENTS_FILE, []],
      [PRESCRIPTIONS_FILE, []],
      [CASES_FILE, []],
      [INVENTORY_FILE, []],
      [FOLLOWUPS_FILE, []]
    ]);
    for (const [filePath, key] of FILE_KEY_MAP.entries()) {
      const remoteData = await fetchFromSupabase(key);
      if (remoteData !== null) {
        jsonCache.set(filePath, { mtimeMs: Date.now(), data: remoteData, fromSupabase: true });
      } else {
        const localData = readJsonFile(filePath, defaults.get(filePath));
        jsonCache.set(filePath, { mtimeMs: Date.now(), data: localData, fromSupabase: true });
        await syncToSupabase(key, localData);
      }
    }
  },

  // Settings
  getSettings() {
    const rawSettings = readJsonFile(SETTINGS_FILE, DEFAULT_SETTINGS);
    const settings = { ...DEFAULT_SETTINGS, ...rawSettings };
    if (!settings.telegramBotToken && process.env.TELEGRAM_BOT_TOKEN) {
      settings.telegramBotToken = process.env.TELEGRAM_BOT_TOKEN;
    }
    if (!settings.telegramChatId && process.env.TELEGRAM_CHAT_ID) {
      settings.telegramChatId = process.env.TELEGRAM_CHAT_ID;
    }
    return settings;
  },

  updateSettings(newSettings) {
    const current = this.getSettings();
    const updated = { ...current, ...newSettings };
    writeJsonFile(SETTINGS_FILE, updated);
    return updated;
  },

  // Appointments
  getAppointments() {
    return readJsonFile(APPOINTMENTS_FILE, []);
  },

  saveAppointments(appointments) {
    return writeJsonFile(APPOINTMENTS_FILE, appointments);
  },

  addAppointment(appointmentData) {
    const appointments = [...this.getAppointments()];
    const dateStr = appointmentData.appointmentDate;
    const sameDay = appointments.filter(a => a.appointmentDate === dateStr);
    const maxSerial = sameDay.reduce((max, a) => Math.max(max, Number(a.serialNumber) || 0), 0);
    const nextSerial = maxSerial + 1;
    const cleanDate = dateStr.replace(/-/g, '');
    const serialCode = `HC-${cleanDate}-${String(nextSerial).padStart(3, '0')}`;

    const isCash = !appointmentData.paymentMethod || appointmentData.paymentMethod.toLowerCase().includes('cash');

    const newAppointment = {
      id: serialCode,
      serialNumber: nextSerial,
      createdAt: new Date().toISOString(),
      status: "Pending", // Pending, Confirmed, Completed, Cancelled
      paymentStatus: isCash ? 'Unpaid' : 'Pending Verification',
      ...appointmentData
    };

    appointments.unshift(newAppointment);
    this.saveAppointments(appointments);
    return newAppointment;
  },

  getAppointmentById(id) {
    const appointments = this.getAppointments();
    return appointments.find(a => a.id === id);
  },

  updateAppointmentStatus(id, status, notes = "", paymentStatus = "") {
    const appointments = [...this.getAppointments()];
    const idx = appointments.findIndex(a => a.id === id);
    if (idx === -1) return null;
    const item = { ...appointments[idx] };
    if (status) item.status = status;
    if (notes !== undefined && notes !== "") item.doctorNotes = notes;
    if (paymentStatus) item.paymentStatus = paymentStatus;
    item.updatedAt = new Date().toISOString();
    appointments[idx] = item;
    this.saveAppointments(appointments);
    return item;
  },

  deleteAppointment(id) {
    let appointments = this.getAppointments();
    const initialLen = appointments.length;
    appointments = appointments.filter(a => a.id !== id);
    if (appointments.length !== initialLen) {
      this.saveAppointments(appointments);
      return true;
    }
    return false;
  },

  getSlotAvailability(dateStr) {
    const settings = this.getSettings();
    const appointments = this.getAppointments();
    const maxPerSlot = settings.maxPerSlot || 5;

    const dayAppointments = appointments.filter(
      a => a.appointmentDate === dateStr && a.status !== "Cancelled"
    );

    const slotCounts = {};
    settings.slots.forEach(slot => {
      slotCounts[slot] = 0;
    });

    dayAppointments.forEach(a => {
      if (slotCounts[a.timeSlot] !== undefined) {
        slotCounts[a.timeSlot]++;
      }
    });

    return settings.slots.map(slot => ({
      slot,
      booked: slotCounts[slot] || 0,
      capacity: maxPerSlot,
      available: (slotCounts[slot] || 0) < maxPerSlot
    }));
  },

  // ================= Digital Prescriptions =================
  getPrescriptions() {
    return readJsonFile(PRESCRIPTIONS_FILE, []);
  },

  getPrescriptionById(id) {
    const list = this.getPrescriptions();
    return list.find(p => p.id === id);
  },

  getPrescriptionByAppointmentId(appointmentId) {
    const list = this.getPrescriptions();
    return list.find(p => p.appointmentId === appointmentId);
  },

  savePrescription(data) {
    const list = [...this.getPrescriptions()];
    const id = data.id || `RX-${Date.now().toString(36).toUpperCase()}`;
    const existingIndex = list.findIndex(p => p.id === id);

    const prescriptionRecord = {
      id,
      createdAt: data.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...data
    };

    if (existingIndex >= 0) {
      list[existingIndex] = prescriptionRecord;
    } else {
      list.unshift(prescriptionRecord);
    }

    writeJsonFile(PRESCRIPTIONS_FILE, list);

    // If followup date is set, automatically schedule a follow-up in Asia/Dhaka date
    if (data.followupDays && parseInt(data.followupDays, 10) > 0) {
      const days = parseInt(data.followupDays, 10);
      const dueDateStr = getDhakaDateStr(days);

      this.scheduleFollowup({
        patientName: data.patientName,
        phone: data.phone,
        prescriptionId: id,
        appointmentId: data.appointmentId,
        daysDuration: days,
        dueDate: dueDateStr,
        symptoms: data.chiefComplaints || data.diagnosis || ''
      });
    }

    // Mark appointment as Completed if linked
    if (data.appointmentId) {
      this.updateAppointmentStatus(data.appointmentId, "Completed");
    }

    return prescriptionRecord;
  },

  deletePrescription(id) {
    let list = this.getPrescriptions();
    const initLen = list.length;
    list = list.filter(p => p.id !== id);
    if (list.length !== initLen) {
      writeJsonFile(PRESCRIPTIONS_FILE, list);
      return true;
    }
    return false;
  },

  // ================= Constitutional Case Sheets =================
  getAllCases() {
    return readJsonFile(CASES_FILE, []);
  },

  getCaseByPhone(phone) {
    if (!phone) return null;
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const cases = this.getAllCases();
    return cases.find(c => c.phone && c.phone.replace(/[^0-9]/g, '') === cleanPhone);
  },

  saveCase(caseData) {
    const cases = [...this.getAllCases()];
    const cleanPhone = caseData.phone ? caseData.phone.replace(/[^0-9]/g, '') : '';
    const existingIndex = cases.findIndex(c => c.phone && c.phone.replace(/[^0-9]/g, '') === cleanPhone);

    const record = {
      phone: caseData.phone,
      patientName: caseData.patientName,
      age: caseData.age,
      gender: caseData.gender,
      miasm: caseData.miasm || [], // Psora, Sycosis, Syphilis, Tubercular
      thermal: caseData.thermal || 'গরমকাতর', // গরমকাতর / শীতকাতর / উভকাতর
      thirst: caseData.thirst || '',
      appetite: caseData.appetite || '',
      tongue: caseData.tongue || '',
      desires: caseData.desires || '', // মিষ্টি, নোনতা, টক, গরম খাদ্য
      aversions: caseData.aversions || '',
      mind: caseData.mind || '', // রাগ, উদ্বেগ, কান্নাশীল, স্মৃতিশক্তি
      sleep: caseData.sleep || '',
      dreams: caseData.dreams || '',
      sweat: caseData.sweat || '',
      bowel: caseData.bowel || '',
      urine: caseData.urine || '',
      pastIllness: caseData.pastIllness || '',
      familyHistory: caseData.familyHistory || '',
      generalNotes: caseData.generalNotes || '',
      updatedAt: new Date().toISOString()
    };

    if (existingIndex >= 0) {
      cases[existingIndex] = { ...cases[existingIndex], ...record };
    } else {
      record.createdAt = new Date().toISOString();
      cases.unshift(record);
    }

    writeJsonFile(CASES_FILE, cases);
    return record;
  },

  // ================= Medicine Inventory =================
  getInventory() {
    return readJsonFile(INVENTORY_FILE, []);
  },

  addMedicine(item) {
    const inventory = [...this.getInventory()];
    const maxNum = inventory.reduce((max, m) => {
      const match = /^MED-(\d+)$/.exec(m.id || '');
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0);
    const newId = `MED-${String(maxNum + 1).padStart(3, '0')}`;
    const newMed = {
      id: newId,
      name: item.name.trim(),
      potency: item.potency || '30C',
      type: item.type || 'Dilution',
      stock: Number.isFinite(parseFloat(item.stock)) ? parseFloat(item.stock) : 0,
      unit: item.unit || 'ml',
      minAlert: Number.isFinite(parseFloat(item.minAlert)) ? parseFloat(item.minAlert) : 15,
      lastUpdated: new Date().toISOString()
    };
    inventory.push(newMed);
    writeJsonFile(INVENTORY_FILE, inventory);
    return newMed;
  },

  updateMedicine(id, updates) {
    const inventory = [...this.getInventory()];
    const idx = inventory.findIndex(m => m.id === id);
    if (idx === -1) return null;
    const item = { ...inventory[idx] };

    if (updates.name !== undefined) item.name = updates.name.trim();
    if (updates.potency !== undefined) item.potency = updates.potency;
    if (updates.type !== undefined) item.type = updates.type;
    if (updates.stock !== undefined && Number.isFinite(parseFloat(updates.stock))) item.stock = parseFloat(updates.stock);
    if (updates.unit !== undefined) item.unit = updates.unit;
    if (updates.minAlert !== undefined && Number.isFinite(parseFloat(updates.minAlert))) item.minAlert = parseFloat(updates.minAlert);
    item.lastUpdated = new Date().toISOString();

    inventory[idx] = item;
    writeJsonFile(INVENTORY_FILE, inventory);
    return item;
  },

  deleteMedicine(id) {
    let inventory = this.getInventory();
    const initLen = inventory.length;
    inventory = inventory.filter(m => m.id !== id);
    if (inventory.length !== initLen) {
      writeJsonFile(INVENTORY_FILE, inventory);
      return true;
    }
    return false;
  },

  getLowStockAlerts() {
    const inventory = this.getInventory();
    return inventory.filter(m => m.stock <= (m.minAlert || 15));
  },

  // ================= Follow-up Reminders =================
  getFollowups() {
    return readJsonFile(FOLLOWUPS_FILE, []);
  },

  scheduleFollowup(data) {
    const list = [...this.getFollowups()];
    const newId = `FOL-${Date.now().toString(36).toUpperCase()}`;
    const newFollowup = {
      id: newId,
      patientName: data.patientName,
      phone: data.phone,
      prescriptionId: data.prescriptionId,
      appointmentId: data.appointmentId,
      daysDuration: data.daysDuration || 15,
      dueDate: data.dueDate, // YYYY-MM-DD
      symptoms: data.symptoms || '',
      reminderSent: false,
      createdAt: new Date().toISOString()
    };
    list.unshift(newFollowup);
    writeJsonFile(FOLLOWUPS_FILE, list);
    return newFollowup;
  },

  markFollowupSent(id) {
    const list = [...this.getFollowups()];
    const idx = list.findIndex(f => f.id === id);
    if (idx === -1) return null;
    const item = {
      ...list[idx],
      reminderSent: true,
      reminderSentAt: new Date().toISOString()
    };
    list[idx] = item;
    writeJsonFile(FOLLOWUPS_FILE, list);
    return item;
  },

  deleteFollowup(id) {
    let list = this.getFollowups();
    const initLen = list.length;
    list = list.filter(f => f.id !== id);
    if (list.length !== initLen) {
      writeJsonFile(FOLLOWUPS_FILE, list);
      return true;
    }
    return false;
  },

  // ================= Patient Self-Service Portal =================
  getPatientPortalData(query) {
    const raw = (query || '').trim();
    const cleanQ = raw.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const digitsQ = raw.replace(/[^0-9]/g, '');
    const todayDhaka = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

    const allAppointments = this.getAppointments();
    const allPrescriptions = this.getPrescriptions();
    const allFollowups = this.getFollowups();

    const matchedAppointments = allAppointments.filter(a => {
      const idClean = (a.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const phoneClean = (a.phone || '').replace(/[^0-9]/g, '');
      const payPhoneClean = (a.paymentPhone || '').replace(/[^0-9]/g, '');
      return (cleanQ && idClean.includes(cleanQ)) ||
        (digitsQ.length >= 6 && (phoneClean.includes(digitsQ) || payPhoneClean.includes(digitsQ)));
    });

    // Resolve patient phone from query or matched appointment
    const resolvedPhone = digitsQ.length >= 6
      ? digitsQ
      : ((matchedAppointments[0] && matchedAppointments[0].phone) ? matchedAppointments[0].phone.replace(/[^0-9]/g, '') : '');

    const matchedIds = new Set(matchedAppointments.map(a => a.id));

    const matchedPrescriptions = allPrescriptions.filter(p => {
      const pPhone = (p.phone || '').replace(/[^0-9]/g, '');
      return (resolvedPhone && pPhone && (pPhone.includes(resolvedPhone) || resolvedPhone.includes(pPhone))) ||
        (p.appointmentId && matchedIds.has(p.appointmentId));
    });

    const enrichedAppointments = matchedAppointments.map(a => {
      const linkedRx = matchedPrescriptions.find(p => p.appointmentId === a.id || p.id === a.id);
      return {
        id: a.id,
        serialNumber: a.serialNumber,
        patientName: a.patientName,
        phone: a.phone,
        age: a.age,
        gender: a.gender,
        patientType: a.patientType,
        appointmentDate: a.appointmentDate,
        timeSlot: a.timeSlot,
        symptoms: a.symptoms,
        status: a.status || 'Pending',
        paymentMethod: a.paymentMethod || 'Cash at Clinic',
        paymentChannel: a.paymentChannel || '',
        paymentStatus: a.paymentStatus || 'Unpaid',
        receiptUrl: `/receipt/${a.id}`,
        prescriptionId: linkedRx ? linkedRx.id : null,
        prescriptionUrl: linkedRx ? `/prescription/${linkedRx.id}` : null
      };
    });

    const upcomingAppointments = enrichedAppointments.filter(
      a => a.status !== 'Cancelled' && a.status !== 'Completed' && a.appointmentDate >= todayDhaka
    );

    const caseRecord = resolvedPhone ? this.getCaseByPhone(resolvedPhone) : null;
    const matchedFollowups = resolvedPhone
      ? allFollowups.filter(f => {
          const fPhone = (f.phone || '').replace(/[^0-9]/g, '');
          return fPhone && (fPhone.includes(resolvedPhone) || resolvedPhone.includes(fPhone));
        })
      : [];

    const latestAppt = matchedAppointments[0] || null;
    const latestRx = matchedPrescriptions[0] || null;
    const patientProfile = (latestAppt || caseRecord || latestRx)
      ? {
          patientName: (latestAppt && latestAppt.patientName) || (caseRecord && caseRecord.patientName) || (latestRx && latestRx.patientName) || '',
          phone: (latestAppt && latestAppt.phone) || (caseRecord && caseRecord.phone) || (latestRx && latestRx.phone) || raw,
          age: (latestAppt && latestAppt.age) || (caseRecord && caseRecord.age) || (latestRx && latestRx.age) || '',
          gender: (latestAppt && latestAppt.gender) || (caseRecord && caseRecord.gender) || (latestRx && latestRx.gender) || ''
        }
      : null;

    return {
      patientProfile,
      upcomingAppointments,
      appointments: enrichedAppointments,
      prescriptions: matchedPrescriptions.map(p => ({
        id: p.id,
        appointmentId: p.appointmentId || '',
        createdAt: p.createdAt,
        diagnosis: p.diagnosis || '',
        chiefComplaints: p.chiefComplaints || '',
        medicines: p.medicines || [],
        advice: p.advice || '',
        followupDays: p.followupDays || '',
        prescriptionUrl: `/prescription/${p.id}`
      })),
      caseHistory: caseRecord
        ? {
            thermal: caseRecord.thermal || '',
            miasm: caseRecord.miasm || [],
            thirst: caseRecord.thirst || '',
            appetite: caseRecord.appetite || '',
            desires: caseRecord.desires || '',
            aversions: caseRecord.aversions || '',
            sleep: caseRecord.sleep || '',
            pastIllness: caseRecord.pastIllness || '',
            familyHistory: caseRecord.familyHistory || '',
            updatedAt: caseRecord.updatedAt
          }
        : null,
      followups: matchedFollowups
    };
  }
};

module.exports = db;
