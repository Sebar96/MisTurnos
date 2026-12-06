// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * DEMO.JS - Modo Demo interactivo en memoria (sin registro ni escritura en Firestore)
 */

const Demo = {

    UID: 'demo-user',
    _active: false,
    _profile: null,
    _patients: [],
    _appointments: [],
    _seq: 100,

    isActive() {
        return this._active === true;
    },

    _offsetDate(days) {
        const d = new Date();
        d.setDate(d.getDate() + days);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    },

    start() {
        this._active = true;
        this._seq = 100;

        const trialExpiry = new Date();
        trialExpiry.setDate(trialExpiry.getDate() + 21);

        this._profile = {
            id: this.UID,
            name: 'Lic. Sofía Martínez',
            specialty: 'Psicología / Consultorio',
            email: 'demo@misturnos.app',
            phone: '1155550000',
            address: 'Av. Santa Fe 2450, Piso 4, CABA',
            mapUrl: 'https://maps.google.com/?q=-34.595,-58.402',
            instagram: '@lic.sofiamartinez',
            facebook: '',
            linkedin: '',
            needsMedicalData: false,
            appointmentTerm: 'sesión',
            messageTone: 'cercano',
            allowsOnline: true,
            onlineLink: 'https://meet.google.com/demo-misturnos',
            defaultDuration: 45,
            workStart: '09:00',
            workEnd: '19:00',
            workDays: [1, 2, 3, 4, 5],
            planId: 'professional',
            planTrial: true,
            planTrialExpiry: trialExpiry.toISOString(),
            subscriptionStatus: 'active',
            onboardingDone: true
        };

        this._patients = [
            {
                id: 'demo-p1',
                name: 'Lucía Fernández',
                phone: '5491155551101',
                email: 'lucia.f@ejemplo.com',
                insurance: 'OSDE 310',
                status: 'active',
                reason: 'Seguimiento semanal',
                observations: 'Prefiere horarios por la mañana.',
                createdAt: new Date().toISOString()
            },
            {
                id: 'demo-p2',
                name: 'Martín Gómez',
                phone: '5491155551102',
                email: 'martin.g@ejemplo.com',
                insurance: 'Swiss Medical',
                status: 'active',
                reason: 'Primera entrevista',
                observations: 'Atención online.',
                createdAt: new Date().toISOString()
            },
            {
                id: 'demo-p3',
                name: 'Carla Benítez',
                phone: '5491155551103',
                email: 'carla.b@ejemplo.com',
                insurance: 'Particular',
                status: 'active',
                reason: 'Control mensual',
                observations: '',
                createdAt: new Date().toISOString()
            },
            {
                id: 'demo-p4',
                name: 'Diego Álvarez',
                phone: '5491155551104',
                email: '',
                insurance: 'Galeno',
                status: 'inactive',
                reason: 'Alta temporal',
                observations: 'Retoma en próximo mes.',
                createdAt: new Date().toISOString()
            }
        ];

        const today = this._offsetDate(0);
        const tomorrow = this._offsetDate(1);
        const inTwoDays = this._offsetDate(2);
        const yesterday = this._offsetDate(-1);

        this._appointments = [
            {
                id: 'demo-a1',
                patientId: 'demo-p1',
                date: today,
                time: '10:00',
                duration: 45,
                reason: 'Sesión de seguimiento',
                notes: 'Traer registro semanal.',
                modality: 'presencial',
                meetingLink: '',
                status: 'confirmed',
                createdAt: new Date().toISOString()
            },
            {
                id: 'demo-a2',
                patientId: 'demo-p2',
                date: today,
                time: '17:30',
                duration: 60,
                reason: 'Primera entrevista',
                notes: 'Enviar enlace 10 min antes.',
                modality: 'online',
                meetingLink: 'https://meet.google.com/demo-misturnos',
                status: 'scheduled',
                createdAt: new Date().toISOString()
            },
            {
                id: 'demo-a3',
                patientId: 'demo-p3',
                date: tomorrow,
                time: '11:00',
                duration: 45,
                reason: 'Control mensual',
                notes: '',
                modality: 'presencial',
                meetingLink: '',
                status: 'scheduled',
                createdAt: new Date().toISOString()
            },
            {
                id: 'demo-a4',
                patientId: 'demo-p1',
                date: inTwoDays,
                time: '09:30',
                duration: 45,
                reason: 'Sesión semanal',
                notes: '',
                modality: 'online',
                meetingLink: 'https://meet.google.com/demo-misturnos',
                status: 'scheduled',
                createdAt: new Date().toISOString()
            },
            {
                id: 'demo-a5',
                patientId: 'demo-p3',
                date: yesterday,
                time: '15:00',
                duration: 45,
                reason: 'Evaluación inicial',
                notes: 'Asistió sin inconvenientes.',
                modality: 'presencial',
                meetingLink: '',
                status: 'completed',
                createdAt: new Date().toISOString()
            }
        ];

        const banner = document.getElementById('demoBanner');
        if (banner) banner.classList.remove('d-none');
    },

    stop() {
        this._active = false;
        this._profile = null;
        this._patients = [];
        this._appointments = [];
        const banner = document.getElementById('demoBanner');
        if (banner) banner.classList.add('d-none');
    },

    getProfile() {
        return this._profile ? { ...this._profile } : null;
    },

    updateProfile(patch) {
        if (!this._profile) return null;
        this._profile = { ...this._profile, ...patch };
        return this.getProfile();
    },

    getPatients() {
        return this._patients.map((p) => ({ ...p }));
    },

    savePatient(patientId, data) {
        const now = new Date().toISOString();
        if (patientId) {
            const idx = this._patients.findIndex((p) => p.id === patientId);
            if (idx !== -1) {
                this._patients[idx] = { ...this._patients[idx], ...data, updatedAt: now };
                return { ...this._patients[idx] };
            }
        }
        const created = { id: `demo-p${++this._seq}`, ...data, createdAt: now };
        this._patients.push(created);
        return { ...created };
    },

    deletePatient(patientId) {
        this._patients = this._patients.filter((p) => p.id !== patientId);
    },

    getAppointments() {
        return this._appointments.map((a) => ({ ...a }));
    },

    saveAppointment(appointmentId, data) {
        const now = new Date().toISOString();
        if (appointmentId) {
            const idx = this._appointments.findIndex((a) => a.id === appointmentId);
            if (idx !== -1) {
                this._appointments[idx] = { ...this._appointments[idx], ...data, updatedAt: now };
                return { ...this._appointments[idx] };
            }
        }
        const created = { id: `demo-a${++this._seq}`, ...data, createdAt: now };
        this._appointments.push(created);
        return { ...created };
    }
};
