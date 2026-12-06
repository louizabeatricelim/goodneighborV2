'use strict';
/**
 * Shared lists and rules used by the models, routes and GET /api/meta.
 * Change a list here and it updates everywhere (including the frontend dropdowns).
 */

// Initiative categories: key -> label shown to users
const CATEGORIES = {
  medical_mission: 'Medical Mission',
  dental_mission: 'Dental Mission',
  blood_donation: 'Blood Donation Drive',
  health_screening: 'Health Screening',
  vaccination: 'Vaccination Drive',
  health_seminar: 'Health Seminar / Talk',
  mental_health: 'Mental Health Support',
  nutrition: 'Nutrition & Feeding Program',
  other: 'Other Health Initiative',
};

// Categories that only verified professionals may host (admins can always host)
const HOSTING_RULES = {
  medical_mission: { requires: ['licensed'], message: 'Only verified licensed health professionals can host medical missions. Apply for verification from your profile.' },
  dental_mission: { requires: ['licensed'], message: 'Only verified licensed health professionals can host dental missions. Apply for verification from your profile.' },
  vaccination: { requires: ['licensed'], message: 'Only verified licensed health professionals can host vaccination drives. Apply for verification from your profile.' },
  health_screening: { requires: ['licensed', 'student'], message: 'Only verified health professionals or health students can host health screenings. Apply for verification from your profile.' },
};

const INITIATIVE_STATUS = ['draft', 'published', 'cancelled'];

// Registrations
const REGISTRATION_STATUS = ['pending', 'approved', 'declined', 'cancelled', 'attended', 'absent'];
// Counts as "already registered" (blocks a second registration for the same initiative)
const ACTIVE_REGISTRATION_STATUS = ['pending', 'approved', 'attended', 'absent'];
// Uses up a slot. Leaving these (declined / cancelled) frees the slot.
const SLOT_HOLDING_STATUS = ['pending', 'approved', 'attended', 'absent'];
/**
 * Allowed status changes: REGISTRATION_TRANSITIONS[from][to] = who may do it.
 * Admins may do anything a host can. Anything not listed is blocked (400).
 * Note: attended/absent can't be cancelled, so attendance history is kept.
 */
const REGISTRATION_TRANSITIONS = {
  pending: { approved: 'host', declined: 'host', cancelled: 'volunteer' },
  approved: { declined: 'host', cancelled: 'volunteer', attended: 'host', absent: 'host' },
  attended: { absent: 'host' }, // attendance correction
  absent: { attended: 'host' }, // attendance correction
  declined: {},
  cancelled: {},
};

// Payment status on the registration itself
const REG_PAYMENT_STATUS = ['not_required', 'unpaid', 'pending', 'confirmed', 'rejected'];
// Status of one payment submission
const PAYMENT_STATUS = ['pending', 'confirmed', 'rejected'];
const PAYMENT_PROVIDERS = {
  gcash: 'GCash',
  qrph: 'QR Ph',
  bank: 'Online banking',
  other: 'Other',
};

const VERIFICATION_STATUS = ['not_submitted', 'pending', 'verified', 'rejected'];

const ORG_TYPES = {
  ngo: 'NGO / Non-profit',
  hospital: 'Hospital / Clinic',
  lgu: 'Barangay / LGU',
  school: 'School / University',
  student_org: 'Student Organization',
  other: 'Other',
};

const NOTIFICATION_TYPES = [
  'registration_submitted', 'new_registration', 'registration_approved', 'registration_declined', 'registration_cancelled',
  'attendance', 'announcement', 'initiative_updated', 'initiative_cancelled', 'initiative_reminder',
  'payment_submitted', 'payment_confirmed', 'payment_rejected',
  'verification_approved', 'verification_rejected',
  'organization', 'system',
];

// Map starting point: Cagayan de Oro
const DEFAULT_CENTER = { lat: 8.4542, lng: 124.6319, zoom: 12 };

const UPLOAD = {
  imageMimes: ['image/jpeg', 'image/png', 'image/webp'],
  docMimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  maxImageBytes: 5 * 1024 * 1024, // 5 MB
  maxDocBytes: 10 * 1024 * 1024, // 10 MB
};

module.exports = {
  CATEGORIES,
  HOSTING_RULES,
  INITIATIVE_STATUS,
  REGISTRATION_STATUS,
  ACTIVE_REGISTRATION_STATUS,
  SLOT_HOLDING_STATUS,
  REGISTRATION_TRANSITIONS,
  REG_PAYMENT_STATUS,
  PAYMENT_STATUS,
  PAYMENT_PROVIDERS,
  VERIFICATION_STATUS,
  ORG_TYPES,
  NOTIFICATION_TYPES,
  DEFAULT_CENTER,
  UPLOAD,
};
