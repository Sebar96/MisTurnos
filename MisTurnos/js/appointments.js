// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * APPOINTMENTS.JS - Firestore
 */

const Appointments = {

    _currentPage: 1,
    _perPage: 20,
    _viewMode: 'list',
    _selectedDate: null,
    _weekStart: null,

    getDefaultDuration() {
        const user = Auth.getCurrentUser() || {};
        const dur = parseInt(user.defaultDuration, 10);
        return (!isNaN(dur) && dur >= 5 && dur <= 480) ? dur : 30;
    },

    getApptDuration(appt) {
        const dur = parseInt(appt && appt.duration, 10);
        return (!isNaN(dur) && dur >= 5 && dur <= 480) ? dur : this.getDefaultDuration();
    },

    timeToMinutes(timeStr) {
        if (!timeStr || !timeStr.includes(':')) return NaN;
        const [h, m] = timeStr.split(':').map(Number);
        if (isNaN(h) || isNaN(m)) return NaN;
        return h * 60 + m;
    },

    minutesToTime(totalMin) {
        const clamped = Math.max(0, Math.min(1439, Math.round(totalMin)));
        const h = String(Math.floor(clamped / 60)).padStart(2, '0');
        const m = String(clamped % 60).padStart(2, '0');
        return `${h}:${m}`;
    },

    getEndTime(timeStr, durationMin) {
        const start = this.timeToMinutes(timeStr);
        if (isNaN(start)) return '';
        return this.minutesToTime(start + durationMin);
    },

    getWorkSchedule() {
        const user = Auth.getCurrentUser() || {};
        return {
            workStart: user.workStart || '08:00',
            workEnd: user.workEnd || '20:00',
            workDays: Array.isArray(user.workDays) ? user.workDays.map(Number) : [1, 2, 3, 4, 5]
        };
    },

    findOverlap(date, time, durationMin, appointments, ignoreAppointmentId) {
        const startA = this.timeToMinutes(time);
        if (isNaN(startA)) return null;
        const endA = startA + durationMin;

        return appointments.find((a) => {
            if (a.date !== date || a.status === 'cancelled' || a.id === ignoreAppointmentId) {
                return false;
            }
            const startB = this.timeToMinutes(a.time);
            if (isNaN(startB)) return false;
            const endB = startB + this.getApptDuration(a);
            return startA < endB && startB < endA;
        }) || null;
    },

    getScheduleWarning(date, time, durationMin) {
        if (!date || !time) return '';
        const { workStart, workEnd, workDays } = this.getWorkSchedule();
        const dayOfWeek = new Date(date + 'T12:00:00').getDay();
        const reasons = [];

        if (!workDays.includes(dayOfWeek)) {
            reasons.push('día no habitual de atención');
        }
        const startMin = this.timeToMinutes(time);
        const endMin = startMin + durationMin;
        const wsMin = this.timeToMinutes(workStart);
        const weMin = this.timeToMinutes(workEnd);
        if (!isNaN(startMin) && !isNaN(wsMin) && !isNaN(weMin)) {
            if (startMin < wsMin || endMin > weMin) {
                reasons.push(`fuera de tu horario (${workStart} a ${workEnd})`);
            }
        }
        return reasons.length > 0 ? `Nota: ${reasons.join(' y ')}. Podés agendarlo igual si es una excepción.` : '';
    },

    _getWeekMonday(dateStr) {
        const base = dateStr ? new Date(dateStr + 'T12:00:00') : new Date();
        const day = base.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        base.setDate(base.getDate() + diff);
        return App.formatDate(base);
    },

    _addDays(dateStr, days) {
        const d = new Date(dateStr + 'T12:00:00');
        d.setDate(d.getDate() + days);
        return App.formatDate(d);
    },

    setView(mode) {
        this._viewMode = mode;
        document.querySelectorAll('[data-appt-view]').forEach((btn) => {
            btn.classList.toggle('active', btn.getAttribute('data-appt-view') === mode);
        });
        const filtersCard = document.getElementById('appointmentsFiltersCard');
        if (filtersCard) {
            filtersCard.classList.toggle('d-none', mode !== 'list');
        }
        if (mode === 'day' && !this._selectedDate) {
            this._selectedDate = App.formatDate(new Date());
        }
        if (mode === 'week' && !this._weekStart) {
            this._weekStart = this._getWeekMonday(App.formatDate(new Date()));
        }
        this.render();
    },

    shiftDay(deltaDays) {
        if (deltaDays === 0) {
            this._selectedDate = App.formatDate(new Date());
        } else {
            const current = this._selectedDate || App.formatDate(new Date());
            this._selectedDate = this._addDays(current, deltaDays);
        }
        this.render();
    },

    shiftWeek(deltaWeeks) {
        if (deltaWeeks === 0) {
            this._weekStart = this._getWeekMonday(App.formatDate(new Date()));
        } else {
            const current = this._weekStart || this._getWeekMonday(App.formatDate(new Date()));
            this._weekStart = this._addDays(current, deltaWeeks * 7);
        }
        this.render();
    },

    async getAll() {
        if (typeof Demo !== 'undefined' && Demo.isActive()) {
            return Demo.getAppointments();
        }
        const uid = Auth.getUid();
        if (!uid) return [];

        const cached = Cache.get(`appointments_${uid}`);
        if (cached) return cached;

        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const snapshot = await Promise.race([
                getDocs(collection(db, 'users', uid, 'appointments')),
                new Promise((_, rej) => setTimeout(() => rej(new Error('timeout appointments.getAll')), 6000))
            ]);
            const appointments = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
            Cache.set(`appointments_${uid}`, appointments);
            if (typeof Monitor !== 'undefined') Monitor.reportServerHealthy(true);
            return appointments;
        } catch (err) {
            console.error('[Appointments] Error getting appointments:', err);
            if (typeof Monitor !== 'undefined') Monitor.reportServerIssue('appointments.getAll', err);
            return [];
        }
    },

    async getById(id) {
        const appointments = await this.getAll();
        return appointments.find((a) => a.id === id) || null;
    },

    async render() {
        const container = document.getElementById('appointmentsList');
        App.showSkeleton(container, 'list');

        const allAppointments = await this.getAll();
        const patients = await Patients.getAll();

        this._allPatients = patients;

        if (this._viewMode === 'day') {
            this.renderDayView(allAppointments, patients);
            return;
        }
        if (this._viewMode === 'week') {
            this.renderWeekView(allAppointments, patients);
            return;
        }

        let appointments = this.applyFilters(allAppointments);

        if (appointments.length === 0) {
            container.innerHTML = `
                <div class="text-center text-muted py-5">
                    <i class="bi bi-calendar-x fs-1 d-block mb-2"></i>
                    <p class="mb-2">No hay turnos en este período</p>
                    <button class="btn btn-primary btn-sm" onclick="Appointments.showModal()">
                        <i class="bi bi-plus-circle me-1"></i>Crear primer turno
                    </button>
                </div>`;
            return;
        }

        appointments.sort((a, b) => {
            const dateCompare = a.date.localeCompare(b.date);
            if (dateCompare !== 0) return dateCompare;
            return a.time.localeCompare(b.time);
        });

        this._allAppointments = appointments;
        this._currentPage = 1;
        this.renderPage();
    },

    renderDayView(allAppointments, patients) {
        const container = document.getElementById('appointmentsList');
        const dateStr = this._selectedDate || App.formatDate(new Date());
        this._selectedDate = dateStr;

        const todayStr = App.formatDate(new Date());
        const isToday = dateStr === todayStr;
        const { workStart, workEnd, workDays } = this.getWorkSchedule();
        const defaultDur = this.getDefaultDuration();
        const dayOfWeek = new Date(dateStr + 'T12:00:00').getDay();
        const isWorkDay = workDays.includes(dayOfWeek);

        const dayAppts = allAppointments
            .filter((a) => a.date === dateStr && a.status !== 'cancelled')
            .sort((a, b) => a.time.localeCompare(b.time));

        const startMin = this.timeToMinutes(workStart);
        const endMin = this.timeToMinutes(workEnd);
        const step = Math.max(15, defaultDur);
        const slots = [];
        for (let t = startMin; t < endMin; t += step) {
            slots.push({ start: t, end: Math.min(t + step, endMin), time: this.minutesToTime(t) });
        }

        const renderedIds = new Set();

        let html = `
            <div class="card border-0 shadow-sm mb-3">
                <div class="card-body d-flex justify-content-between align-items-center flex-wrap gap-2 py-2">
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-secondary" onclick="Appointments.shiftDay(-1)" title="Día anterior"><i class="bi bi-chevron-left"></i></button>
                        <button class="btn btn-outline-primary" onclick="Appointments.shiftDay(0)">Hoy</button>
                        <button class="btn btn-outline-secondary" onclick="Appointments.shiftDay(1)" title="Día siguiente"><i class="bi bi-chevron-right"></i></button>
                    </div>
                    <div class="text-center">
                        <strong class="text-capitalize">${App.getDayOfWeek(dateStr)}</strong> · ${App.formatDateHuman(dateStr)}
                        ${isToday ? '<span class="badge bg-primary ms-1">HOY</span>' : ''}
                        ${!isWorkDay ? '<span class="badge bg-secondary ms-1">Día no laboral</span>' : ''}
                    </div>
                    <small class="text-muted"><i class="bi bi-clock me-1"></i>Bloques de ${defaultDur} min (${workStart}–${workEnd})</small>
                </div>
            </div>
            <div class="day-schedule">`;

        const renderApptBlock = (appt) => {
            renderedIds.add(appt.id);
            const patient = patients.find((p) => p.id === appt.patientId);
            const patientName = App.escapeHtml(patient ? patient.name : 'Paciente eliminado');
            const dur = this.getApptDuration(appt);
            const endTime = this.getEndTime(appt.time, dur);
            const apptIdAttr = App.escapeAttr(appt.id);
            const canOperate = appt.status === 'scheduled' || appt.status === 'confirmed';

            return `
                <div class="day-appt-card status-${appt.status}">
                    <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
                        <div>
                            <div class="fw-bold">${appt.time} – ${endTime} <span class="badge bg-light text-dark border ms-1">${dur} min</span>
                                ${appt.modality === 'online' ? '<span class="badge bg-info bg-opacity-10 text-info ms-1"><i class="bi bi-camera-video me-1"></i>Online</span>' : ''}
                            </div>
                            <div class="fw-semibold mt-1"><i class="bi bi-person me-1"></i>${patientName}</div>
                            ${appt.reason ? `<small class="text-muted">${App.escapeHtml(appt.reason)}</small>` : ''}
                        </div>
                        <div class="d-flex align-items-center gap-1 flex-wrap">
                            <span class="badge badge-status badge-${appt.status} me-1">${this.getStatusLabel(appt.status)}</span>
                            ${patient && patient.phone ? `<button class="btn btn-outline-success btn-sm" title="WhatsApp" onclick="Messages.showModal('${apptIdAttr}')"><i class="bi bi-whatsapp"></i></button>` : ''}
                            ${appt.status === 'scheduled' ? `<button class="btn btn-outline-success btn-sm" title="Confirmar" onclick="Appointments.changeStatus('${apptIdAttr}', 'confirmed')"><i class="bi bi-check-lg"></i></button>` : ''}
                            <button class="btn btn-outline-secondary btn-sm" title="Editar" onclick="Appointments.showModal('${apptIdAttr}')"><i class="bi bi-pencil"></i></button>
                            ${canOperate ? `<button class="btn btn-outline-danger btn-sm" title="Cancelar" onclick="Appointments.cancel('${apptIdAttr}')"><i class="bi bi-x-lg"></i></button>` : ''}
                        </div>
                    </div>
                </div>`;
        };

        slots.forEach((slot) => {
            const overlapping = dayAppts.filter((a) => {
                const s = this.timeToMinutes(a.time);
                const e = s + this.getApptDuration(a);
                return s < slot.end && slot.start < e;
            });
            const startingHere = overlapping.filter((a) => !renderedIds.has(a.id));

            html += `
                <div class="day-slot-row">
                    <div class="day-slot-time">${slot.time}</div>
                    <div class="day-slot-content">`;

            if (startingHere.length > 0) {
                html += startingHere.map(renderApptBlock).join('');
            } else if (overlapping.length > 0) {
                html += `<div class="day-slot-occupied text-muted small"><i class="bi bi-arrow-up-short me-1"></i>Ocupado (en curso)</div>`;
            } else {
                html += `
                    <button type="button" class="day-slot-free" onclick="Appointments.showModal(null, null, false, { date: '${dateStr}', time: '${slot.time}' })">
                        <span>Disponible</span>
                        <span class="text-primary fw-semibold"><i class="bi bi-plus-circle me-1"></i>Agendar</span>
                    </button>`;
            }

            html += `</div></div>`;
        });

        const extraAppts = dayAppts.filter((a) => !renderedIds.has(a.id));
        if (extraAppts.length > 0) {
            html += `<div class="mt-3"><small class="text-muted fw-semibold d-block mb-2">Fuera de horario habitual:</small>${extraAppts.map(renderApptBlock).join('')}</div>`;
        }

        html += `</div>`;
        container.innerHTML = html;
    },

    renderWeekView(allAppointments, patients) {
        const container = document.getElementById('appointmentsList');
        const weekStart = this._weekStart || this._getWeekMonday(App.formatDate(new Date()));
        this._weekStart = weekStart;
        const weekEnd = this._addDays(weekStart, 6);
        const todayStr = App.formatDate(new Date());
        const { workDays } = this.getWorkSchedule();

        let html = `
            <div class="card border-0 shadow-sm mb-3">
                <div class="card-body d-flex justify-content-between align-items-center flex-wrap gap-2 py-2">
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-secondary" onclick="Appointments.shiftWeek(-1)" title="Semana anterior"><i class="bi bi-chevron-left"></i></button>
                        <button class="btn btn-outline-primary" onclick="Appointments.shiftWeek(0)">Esta semana</button>
                        <button class="btn btn-outline-secondary" onclick="Appointments.shiftWeek(1)" title="Semana siguiente"><i class="bi bi-chevron-right"></i></button>
                    </div>
                    <strong>${App.formatDateShort(weekStart)} – ${App.formatDateShort(weekEnd)}</strong>
                    <small class="text-muted">Tocá un turno para editar o + para agendar</small>
                </div>
            </div>
            <div class="week-grid">`;

        for (let i = 0; i < 7; i++) {
            const dayStr = this._addDays(weekStart, i);
            const isToday = dayStr === todayStr;
            const dayOfWeek = new Date(dayStr + 'T12:00:00').getDay();
            const isWorkDay = workDays.includes(dayOfWeek);

            const dayAppts = allAppointments
                .filter((a) => a.date === dayStr && a.status !== 'cancelled')
                .sort((a, b) => a.time.localeCompare(b.time));

            html += `
                <div class="week-day-col ${isToday ? 'is-today' : ''} ${!isWorkDay ? 'is-offday' : ''}">
                    <div class="week-day-header">
                        <div>
                            <div class="small text-uppercase fw-bold ${isToday ? 'text-primary' : 'text-muted'}">${App.getDayOfWeek(dayStr).slice(0, 3)}</div>
                            <div class="fw-semibold">${App.formatDateShort(dayStr)}</div>
                        </div>
                        <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2" title="Agendar este día"
                                onclick="Appointments.showModal(null, null, false, { date: '${dayStr}' })">
                            <i class="bi bi-plus"></i>
                        </button>
                    </div>
                    <div class="week-day-body">
                        ${dayAppts.length === 0 ? `<div class="text-muted small text-center py-3 opacity-75">Sin turnos</div>` : dayAppts.map((a) => {
                            const patient = patients.find((p) => p.id === a.patientId);
                            const dur = this.getApptDuration(a);
                            const endTime = this.getEndTime(a.time, dur);
                            return `
                                <div class="week-appt-chip status-${a.status}" onclick="Appointments.showModal('${App.escapeAttr(a.id)}')">
                                    <div class="fw-bold small">${a.time}–${endTime}</div>
                                    <div class="text-truncate small">${App.escapeHtml(patient ? patient.name : 'Paciente')}</div>
                                </div>`;
                        }).join('')}
                    </div>
                </div>`;
        }

        html += `</div>`;
        container.innerHTML = html;
    },

    renderPage() {
        const appointments = this._allAppointments || [];
        const patients = this._allPatients || [];
        const container = document.getElementById('appointmentsList');
        const totalPages = Math.ceil(appointments.length / this._perPage);
        const start = (this._currentPage - 1) * this._perPage;
        const pageAppointments = appointments.slice(start, start + this._perPage);

        let html = pageAppointments.map((appt) => {
            const patient = patients.find((p) => p.id === appt.patientId);
            const patientName = App.escapeHtml(patient ? patient.name : 'Paciente eliminado');
            const patientPhone = patient ? patient.phone : '';
            const patientPhoneAttr = App.escapeAttr(patientPhone);
            const patientNameAttr = App.escapeAttr(patient ? patient.name : '');
            const apptReason = App.escapeHtml(appt.reason || '');
            const apptNotes = App.escapeHtml(appt.notes || '');
            const apptIdAttr = App.escapeAttr(appt.id);

            const apptDate = new Date(appt.date + 'T' + appt.time);
            const isPast = apptDate < new Date();
            const isToday = appt.date === App.formatDate(new Date());

            const canOperate = appt.status === 'scheduled' || appt.status === 'confirmed';

            const dur = this.getApptDuration(appt);
            const endTime = this.getEndTime(appt.time, dur);

            return `
                <div class="list-group-item appointment-item status-${appt.status}">
                    <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
                        <div class="flex-grow-1">
                            <div class="d-flex align-items-center flex-wrap gap-2 mb-1">
                                <span class="badge ${isToday ? 'bg-primary' : 'bg-light text-dark'}">
                                    ${isToday ? 'HOY' : App.formatDateShort(appt.date)}
                                </span>
                                <span class="fw-bold fs-5">${appt.time}</span>
                                <small class="text-muted">– ${endTime} (${dur} min)</small>
                                <small class="text-muted">${App.getDayOfWeek(appt.date)}</small>
                                ${appt.modality === 'online' ? `
                                    <span class="badge bg-info bg-opacity-10 text-info border border-info border-opacity-25 ms-1">
                                        <i class="bi bi-camera-video me-1"></i>Online
                                    </span>
                                ` : ''}
                            </div>
                            <div class="mb-1">
                                <i class="bi bi-person me-1"></i>
                                <span class="fw-semibold">${patientName}</span>
                            </div>
                            ${apptReason ? `<small class="text-muted"><i class="bi bi-chat-dots me-1"></i>${apptReason}</small>` : ''}
                            ${apptNotes ? `<small class="text-muted d-block"><i class="bi bi-sticky me-1"></i>${apptNotes}</small>` : ''}
                        </div>
                        <div class="d-flex flex-column align-items-end gap-2">
                            <span class="badge badge-status badge-${appt.status}">
                                ${this.getStatusLabel(appt.status)}
                            </span>
                            <div class="d-flex gap-1 flex-wrap justify-content-end">
                                ${appt.modality === 'online' && appt.meetingLink ? `
                                    <a href="${App.escapeAttr(appt.meetingLink)}" target="_blank" rel="noopener"
                                       class="btn btn-outline-info btn-sm" title="Abrir enlace de videollamada">
                                        <i class="bi bi-camera-video"></i>
                                    </a>
                                ` : ''}
                                ${patientPhone ? `
                                    <button class="btn btn-outline-success btn-sm" title="Mensajes WhatsApp"
                                            onclick="Messages.showModal('${apptIdAttr}')">
                                        <i class="bi bi-whatsapp"></i>
                                    </button>
                                ` : ''}
                                ${appt.status === 'scheduled' ? `
                                    <button class="btn btn-outline-success btn-sm" title="Confirmar"
                                            onclick="Appointments.changeStatus('${apptIdAttr}', 'confirmed')">
                                        <i class="bi bi-check-lg"></i>
                                    </button>
                                ` : ''}
                                ${appt.status === 'confirmed' ? `
                                    <button class="btn btn-outline-primary btn-sm" title="Marcar como realizado"
                                            onclick="Appointments.changeStatus('${apptIdAttr}', 'completed')">
                                        <i class="bi bi-check-circle"></i>
                                    </button>
                                ` : ''}
                                ${canOperate ? `
                                    <button class="btn btn-outline-warning btn-sm" title="Reprogramar"
                                            onclick="Appointments.showModal('${apptIdAttr}', null, true)">
                                        <i class="bi bi-arrow-repeat"></i>
                                    </button>
                                ` : ''}
                                <button class="btn btn-outline-secondary btn-sm" title="Editar"
                                        onclick="Appointments.showModal('${apptIdAttr}')">
                                    <i class="bi bi-pencil"></i>
                                </button>
                                ${canOperate ? `
                                    <button class="btn btn-outline-danger btn-sm" title="Cancelar"
                                            onclick="Appointments.cancel('${apptIdAttr}')">
                                        <i class="bi bi-x-lg"></i>
                                    </button>
                                ` : ''}
                            </div>
                        </div>
                    </div>
                </div>`;
        }).join('');

        if (totalPages > 1) {
            html += `
                <div class="list-group-item">
                    <div class="d-flex justify-content-between align-items-center py-2">
                        <small class="text-muted">Mostrando ${start + 1}-${Math.min(start + this._perPage, appointments.length)} de ${appointments.length} turnos</small>
                        <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-secondary" ${this._currentPage === 1 ? 'disabled' : ''} onclick="Appointments.goToPage(${this._currentPage - 1})">
                                <i class="bi bi-chevron-left"></i>
                            </button>
                            <button class="btn btn-outline-secondary" disabled>Página ${this._currentPage} de ${totalPages}</button>
                            <button class="btn btn-outline-secondary" ${this._currentPage === totalPages ? 'disabled' : ''} onclick="Appointments.goToPage(${this._currentPage + 1})">
                                <i class="bi bi-chevron-right"></i>
                            </button>
                        </div>
                    </div>
                </div>`;
        }

        container.innerHTML = html;
    },

    goToPage(page) {
        this._currentPage = page;
        this.renderPage();
        document.getElementById('appointmentsList').scrollIntoView({ behavior: 'smooth' });
    },

    applyFilters(appointments) {
        const dateFrom = document.getElementById('apptDateFrom')?.value;
        const dateTo = document.getElementById('apptDateTo')?.value;
        const statusFilter = document.getElementById('apptStatusFilter')?.value;
        const patientSearch = document.getElementById('apptPatientSearch')?.value?.toLowerCase();

        let filtered = [...appointments];

        if (dateFrom) {
            filtered = filtered.filter((a) => a.date >= dateFrom);
        }

        if (dateTo) {
            filtered = filtered.filter((a) => a.date <= dateTo);
        }

        if (statusFilter && statusFilter !== 'all') {
            filtered = filtered.filter((a) => a.status === statusFilter);
        }

        if (patientSearch) {
            const patients = this._allPatients || [];
            const matchingIds = patients
                .filter((p) => p.name.toLowerCase().includes(patientSearch))
                .map((p) => p.id);
            filtered = filtered.filter((a) => matchingIds.includes(a.patientId));
        }

        return filtered;
    },

    async filter() {
        let appointments = await this.getAll();
        const patients = await Patients.getAll();

        appointments = this.applyFilters(appointments);

        this._allAppointments = appointments;
        this._allPatients = patients;
        this._currentPage = 1;

        const container = document.getElementById('appointmentsList');
        if (appointments.length === 0) {
            container.innerHTML = `
                <div class="text-center text-muted py-5">
                    <i class="bi bi-calendar-x fs-1 d-block mb-2"></i>
                    No se encontraron turnos con esos filtros
                </div>`;
        } else {
            appointments.sort((a, b) => {
                const dateCompare = a.date.localeCompare(b.date);
                if (dateCompare !== 0) return dateCompare;
                return a.time.localeCompare(b.time);
            });
            this.renderPage();
        }
    },

    _wizard: {
        step: 1,
        selectedPatientId: null,
        appointmentId: null,
        reschedule: false,
        prefillDate: null,
        prefillTime: null,
        modal: null
    },

    async showModal(appointmentId = null, preselectedPatientId = null, reschedule = false, prefill = null) {
        const isEditing = appointmentId !== null;
        const appointment = isEditing ? await this.getById(appointmentId) : null;

        let startStep;
        let selectedPatientId;

        if (isEditing || reschedule) {
            startStep = 2;
            selectedPatientId = appointment ? appointment.patientId : preselectedPatientId;
        } else if (preselectedPatientId) {
            startStep = 2;
            selectedPatientId = preselectedPatientId;
        } else {
            startStep = 1;
            selectedPatientId = null;
        }

        this._wizard = {
            step: startStep,
            selectedPatientId: selectedPatientId,
            appointmentId: appointmentId,
            reschedule: reschedule,
            prefillDate: prefill && prefill.date ? prefill.date : null,
            prefillTime: prefill && prefill.time ? prefill.time : null,
            modal: null
        };

        let title = 'Nuevo Turno';
        if (isEditing && reschedule) title = 'Reprogramar Turno';
        else if (isEditing) title = 'Editar Turno';
        document.getElementById('modalTitle').textContent = title;

        document.getElementById('modalFooter').innerHTML = '';

        if (startStep === 1) {
            this.renderPatientStep();
        } else {
            this.renderDateTimeStep();
        }

        this._wizard.modal = new bootstrap.Modal(document.getElementById('appModal'));
        this._wizard.modal.show();
    },

    async renderPatientStep() {
        const allPatients = await Patients.getAll();
        const patients = allPatients.filter((p) => p.status === 'active');
        const body = document.getElementById('modalBody');

        body.innerHTML = `
            <div class="mb-3">
                <div class="input-group">
                    <span class="input-group-text"><i class="bi bi-search"></i></span>
                    <input type="text" class="form-control" id="wizardPatientSearch"
                           placeholder="Buscar paciente por nombre o teléfono..."
                           oninput="Appointments.filterPatientStep()" autofocus>
                </div>
            </div>
            <div id="wizardPatientList" style="max-height: 300px; overflow-y: auto;">
                ${this.renderPatientList(patients)}
            </div>
            <hr class="my-3">
            <div class="text-center">
                <p class="text-muted small mb-2">¿No encontrás al paciente?</p>
                <button class="btn btn-outline-success" onclick="Appointments.showQuickCreate()">
                    <i class="bi bi-person-plus me-2"></i>Crear paciente rápido
                </button>
            </div>
            <div id="quickCreateForm" class="d-none mt-3">
                <div class="card border-success">
                    <div class="card-body">
                        <h6 class="card-title fw-bold text-success">
                            <i class="bi bi-lightning me-1"></i>Creación rápida
                        </h6>
                        <form onsubmit="Patients.quickCreate(event, (newId) => Appointments.onQuickPatientCreated(newId))">
                            <div class="row g-2">
                                <div class="col-md-6">
                                    <input type="text" class="form-control" id="qcName"
                                           placeholder="Nombre completo *" required>
                                </div>
                                <div class="col-md-6">
                                    <input type="tel" class="form-control" id="qcPhone"
                                           placeholder="Teléfono *" required>
                                </div>
                            </div>
                            <div class="d-flex gap-2 mt-3">
                                <button type="submit" class="btn btn-success btn-sm">
                                    <i class="bi bi-check-circle me-1"></i>Crear y seleccionar
                                </button>
                                <button type="button" class="btn btn-outline-secondary btn-sm"
                                        onclick="Appointments.hideQuickCreate()">
                                    Cancelar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>`;

        document.getElementById('modalFooter').innerHTML = `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>`;

        setTimeout(() => {
            const search = document.getElementById('wizardPatientSearch');
            if (search) search.focus();
        }, 300);
    },

    renderPatientList(patients) {
        if (patients.length === 0) {
            return `
                <div class="text-center text-muted py-3">
                    <i class="bi bi-person-x d-block mb-1"></i>
                    No se encontraron pacientes
                </div>`;
        }

        return patients.map((p) => {
            const isSelected = this._wizard.selectedPatientId === p.id;
            const initials = p.name.split(' ').filter((w) => w.length > 2).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

            return `
                <div class="d-flex align-items-center p-2 rounded mb-1 wizard-patient-item
                            ${isSelected ? 'bg-primary bg-opacity-10' : ''}"
                     style="cursor: pointer; transition: background 0.2s;"
                     onmouseover="this.style.background='var(--primary-light)'"
                     onmouseout="this.style.background='${isSelected ? 'rgba(79,70,229,0.1)' : ''}'"
                     onclick="Appointments.selectPatient('${p.id}')">
                    <div class="patient-avatar me-3" style="width:40px;height:40px;font-size:0.9rem;flex-shrink:0">
                        ${initials}
                    </div>
                    <div class="flex-grow-1 min-width-0">
                        <div class="fw-semibold text-truncate">${p.name}</div>
                        <small class="text-muted">
                            <i class="bi bi-telephone me-1"></i>${p.phone || 'Sin teléfono'}
                            ${p.insurance ? ` · <i class="bi bi-hospital me-1"></i>${p.insurance}` : ''}
                        </small>
                    </div>
                    <i class="bi bi-chevron-right text-muted"></i>
                </div>`;
        }).join('');
    },

    async filterPatientStep() {
        const search = document.getElementById('wizardPatientSearch').value.toLowerCase();
        const allPatients = await Patients.getAll();
        const patients = allPatients.filter((p) => p.status === 'active');

        const filtered = search
            ? patients.filter((p) =>
                p.name.toLowerCase().includes(search) ||
                (p.phone && p.phone.includes(search))
            )
            : patients;

        document.getElementById('wizardPatientList').innerHTML = this.renderPatientList(filtered);
    },

    async selectPatient(patientId) {
        this._wizard.selectedPatientId = patientId;

        const patient = await Patients.getById(patientId);
        const name = patient ? patient.name : '';

        document.getElementById('modalTitle').textContent = `Turno para ${name}`;

        this._wizard.step = 2;
        this.renderDateTimeStep();
    },

    goBackToPatientStep() {
        this._wizard.step = 1;
        document.getElementById('modalTitle').textContent = 'Nuevo Turno';
        this.renderPatientStep();
    },

    showQuickCreate() {
        const form = document.getElementById('quickCreateForm');
        form.classList.remove('d-none');
        document.getElementById('qcName').focus();
    },

    hideQuickCreate() {
        document.getElementById('quickCreateForm').classList.add('d-none');
        document.getElementById('qcName').value = '';
        document.getElementById('qcPhone').value = '';
    },

    onQuickPatientCreated(newPatientId) {
        this.selectPatient(newPatientId);
    },

    toggleModalityLink(isOnline) {
        const group = document.getElementById('aMeetingLinkGroup');
        if (group) {
            if (isOnline) {
                group.classList.remove('d-none');
                const input = document.getElementById('aMeetingLink');
                if (input && !input.value) {
                    const currentUser = Auth.getCurrentUser() || {};
                    if (currentUser.onlineLink) input.value = currentUser.onlineLink;
                }
            } else {
                group.classList.add('d-none');
            }
        }
    },

    async renderDateTimeStep() {
        const patient = await Patients.getById(this._wizard.selectedPatientId);
        const isEditing = this._wizard.appointmentId !== null;
        const appointment = isEditing ? await this.getById(this._wizard.appointmentId) : null;
        const reschedule = this._wizard.reschedule;

        const now = new Date();
        const defaultDate = appointment ? appointment.date : (this._wizard.prefillDate || App.formatDate(now));
        const defaultTime = appointment ? appointment.time : (this._wizard.prefillTime || String(Math.min(23, now.getHours() + 1)).padStart(2, '0') + ':00');
        const defaultDuration = appointment ? this.getApptDuration(appointment) : this.getDefaultDuration();
        const scheduleWarning = this.getScheduleWarning(defaultDate, defaultTime, defaultDuration);

        const currentUser = Auth.getCurrentUser() || {};
        const allowsOnline = currentUser.allowsOnline === true;
        const currentModality = appointment ? (appointment.modality || 'presencial') : 'presencial';
        const defaultMeetingLink = appointment ? (appointment.meetingLink || '') : (currentUser.onlineLink || '');
        const appointmentTerm = currentUser.appointmentTerm || 'turno';
        const termName = appointmentTerm === 'sesion' ? 'Sesión' : (appointmentTerm === 'consulta' ? 'Consulta' : 'Turno');

        const body = document.getElementById('modalBody');

        body.innerHTML = `
            <div class="d-flex align-items-center p-3 mb-3 rounded bg-primary bg-opacity-10">
                <div class="patient-avatar me-3" style="width:44px;height:44px;font-size:0.95rem">
                    ${patient ? patient.name.split(' ').filter((w) => w.length > 2).map((w) => w[0]).slice(0, 2).join('').toUpperCase() : '??'}
                </div>
                <div class="flex-grow-1">
                    <div class="fw-bold">${patient ? patient.name : 'Paciente no encontrado'}</div>
                    <small class="text-muted">
                        <i class="bi bi-telephone me-1"></i>${patient ? (patient.phone || 'Sin teléfono') : ''}
                        ${patient && patient.insurance ? ` · ${patient.insurance}` : ''}
                    </small>
                </div>
                ${!isEditing && !reschedule ? `
                    <button class="btn btn-sm btn-outline-primary" onclick="Appointments.goBackToPatientStep()" title="Cambiar paciente">
                        <i class="bi bi-arrow-left me-1"></i>Cambiar
                    </button>
                ` : ''}
            </div>

            <form id="appointmentForm" onsubmit="Appointments.saveFromForm(event, '${this._wizard.appointmentId || ''}', ${reschedule})">
                <div class="row g-3">
                    <div class="col-md-4">
                        <label class="form-label fw-semibold">
                            <i class="bi bi-calendar3 me-1"></i>Fecha *
                        </label>
                        <input type="date" class="form-control form-control-lg" id="aDate" required value="${defaultDate}" onchange="Appointments.updateScheduleWarning()">
                    </div>
                    <div class="col-md-4">
                        <label class="form-label fw-semibold">
                            <i class="bi bi-clock me-1"></i>Hora *
                        </label>
                        <input type="time" class="form-control form-control-lg" id="aTime" required value="${defaultTime}" onchange="Appointments.updateScheduleWarning()">
                    </div>
                    <div class="col-md-4">
                        <label class="form-label fw-semibold">
                            <i class="bi bi-hourglass-split me-1"></i>Duración (min) *
                        </label>
                        <input type="number" class="form-control form-control-lg" id="aDuration" min="5" max="480" step="5" required value="${defaultDuration}" oninput="Appointments.updateScheduleWarning()">
                        <div class="d-flex flex-wrap gap-1 mt-1">
                            ${[15, 30, 45, 60, 90].map((m) => `<button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" onclick="Appointments.setDurationPreset(${m})">${m}m</button>`).join('')}
                        </div>
                    </div>
                    <div class="col-12 ${scheduleWarning ? '' : 'd-none'}" id="aScheduleWarning">
                        <div class="alert alert-warning py-2 px-3 small mb-0"><i class="bi bi-info-circle me-1"></i><span id="aScheduleWarningText">${scheduleWarning}</span></div>
                    </div>
                    ${isEditing ? `
                        <div class="col-md-6">
                            <label class="form-label fw-semibold">Estado</label>
                            <select class="form-select" id="aStatus">
                                <option value="scheduled" ${appointment.status === 'scheduled' ? 'selected' : ''}>Programado</option>
                                <option value="confirmed" ${appointment.status === 'confirmed' ? 'selected' : ''}>Confirmado</option>
                                <option value="completed" ${appointment.status === 'completed' ? 'selected' : ''}>Realizado</option>
                                <option value="cancelled" ${appointment.status === 'cancelled' ? 'selected' : ''}>Cancelado</option>
                            </select>
                        </div>
                    ` : ''}
                    <div class="col-md-6">
                        <label class="form-label fw-semibold">Motivo</label>
                        <input type="text" class="form-control" id="aReason"
                               value="${appointment ? (appointment.reason || '') : ''}"
                               placeholder="Consulta general, control, etc.">
                    </div>
                    ${allowsOnline ? `
                        <div class="col-12">
                            <label class="form-label fw-semibold"><i class="bi bi-geo-alt me-1"></i>Modalidad de la ${termName}</label>
                            <div class="d-flex gap-4">
                                <div class="form-check">
                                    <input class="form-check-input" type="radio" name="aModality" id="modalityPresencial" value="presencial" ${currentModality !== 'online' ? 'checked' : ''} onchange="Appointments.toggleModalityLink(false)">
                                    <label class="form-check-label" for="modalityPresencial">📍 Presencial</label>
                                </div>
                                <div class="form-check">
                                    <input class="form-check-input" type="radio" name="aModality" id="modalityOnline" value="online" ${currentModality === 'online' ? 'checked' : ''} onchange="Appointments.toggleModalityLink(true)">
                                    <label class="form-check-label" for="modalityOnline">💻 Online (Videollamada)</label>
                                </div>
                            </div>
                        </div>
                        <div class="col-12 ${currentModality !== 'online' ? 'd-none' : ''}" id="aMeetingLinkGroup">
                            <label class="form-label fw-semibold"><i class="bi bi-camera-video me-1"></i>Enlace de videollamada</label>
                            <div class="input-group">
                                <span class="input-group-text"><i class="bi bi-link-45deg"></i></span>
                                <input type="url" class="form-control" id="aMeetingLink" value="${App.escapeAttr(defaultMeetingLink)}" placeholder="https://meet.google.com/...">
                            </div>
                            <small class="text-muted">Se enviará automáticamente al confirmar por WhatsApp.</small>
                        </div>
                    ` : ''}
                    <div class="col-12">
                        <label class="form-label fw-semibold">Notas internas</label>
                        <textarea class="form-control" id="aNotes" rows="2"
                                  placeholder="Notas privadas sobre el turno...">${appointment ? (appointment.notes || '') : ''}</textarea>
                    </div>
                </div>
            </form>`;

        document.getElementById('modalFooter').innerHTML = `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="submit" class="btn btn-primary btn-lg" form="appointmentForm">
                <i class="bi bi-check-circle me-2"></i>${isEditing ? 'Guardar Cambios' : 'Crear Turno'}
            </button>`;
    },

    setDurationPreset(minutes) {
        const input = document.getElementById('aDuration');
        if (input) {
            input.value = minutes;
            this.updateScheduleWarning();
        }
    },

    updateScheduleWarning() {
        const date = document.getElementById('aDate')?.value;
        const time = document.getElementById('aTime')?.value;
        const duration = parseInt(document.getElementById('aDuration')?.value, 10) || this.getDefaultDuration();
        const box = document.getElementById('aScheduleWarning');
        const textEl = document.getElementById('aScheduleWarningText');
        if (!box || !textEl) return;

        const msg = this.getScheduleWarning(date, time, duration);
        textEl.textContent = msg;
        box.classList.toggle('d-none', !msg);
    },

    async saveFromForm(event, appointmentId, reschedule) {
        event.preventDefault();

        reschedule = (reschedule === 'true' || reschedule === true);

        const { doc, setDoc, addDoc, collection } = window.firebaseExports;
        const db = window.firebaseDB;
        const uid = Auth.getUid();

        const durationVal = parseInt(document.getElementById('aDuration')?.value, 10) || this.getDefaultDuration();

        const data = {
            patientId: this._wizard.selectedPatientId,
            date: document.getElementById('aDate').value,
            time: document.getElementById('aTime').value,
            duration: Math.max(5, Math.min(480, durationVal)),
            reason: App.sanitize(document.getElementById('aReason').value.trim()),
            notes: App.sanitize(document.getElementById('aNotes').value.trim())
        };

        const modalityEl = document.querySelector('input[name="aModality"]:checked');
        data.modality = modalityEl ? modalityEl.value : 'presencial';
        if (data.modality === 'online') {
            const meetingLinkEl = document.getElementById('aMeetingLink');
            data.meetingLink = meetingLinkEl ? meetingLinkEl.value.trim() : '';
        } else {
            data.meetingLink = '';
        }

        const statusSelect = document.getElementById('aStatus');
        data.status = statusSelect ? statusSelect.value : 'scheduled';

        if (!data.patientId || !data.date || !data.time) {
            App.showToast('Completá paciente, fecha y hora', 'warning');
            return;
        }

        const appointments = await this.getAll();
        const conflict = this.findOverlap(data.date, data.time, data.duration, appointments, appointmentId);

        if (conflict) {
            const patient = await Patients.getById(conflict.patientId);
            const conflictEnd = this.getEndTime(conflict.time, this.getApptDuration(conflict));
            App.showToast(
                `Se superpone con el turno de ${patient ? patient.name : 'otro paciente'} (${conflict.time}–${conflictEnd}) el ${App.formatDateHuman(data.date)}`,
                'warning'
            );
            return;
        }

        try {
            if (typeof Demo !== 'undefined' && Demo.isActive()) {
                Demo.saveAppointment(appointmentId, data);
                App.showToast(
                    appointmentId ? (reschedule ? 'Turno reprogramado (Demo)' : 'Turno actualizado (Demo)') : 'Turno creado (Demo)',
                    'success'
                );
                bootstrap.Modal.getInstance(document.getElementById('appModal')).hide();
                this.render();
                return;
            }

            if (appointmentId) {
                await setDoc(doc(db, 'users', uid, 'appointments', appointmentId), {
                    ...data,
                    updatedAt: new Date().toISOString()
                }, { merge: true });
                Cache.invalidate(`appointments_${uid}`);
                App.showToast(reschedule ? 'Turno reprogramado' : 'Turno actualizado', 'success');
            } else {
                await addDoc(collection(db, 'users', uid, 'appointments'), {
                    ...data,
                    createdAt: new Date().toISOString()
                });
                Cache.invalidate(`appointments_${uid}`);
                App.showToast('Turno creado correctamente', 'success');
            }

            bootstrap.Modal.getInstance(document.getElementById('appModal')).hide();
            this.render();
        } catch (err) {
            console.error('[Appointments] Error saving:', err);
            if (typeof Monitor !== 'undefined') Monitor.reportServerIssue('appointments.saveFromForm', err);
            App.showToast('Error al guardar el turno', 'danger');
        }
    },

    async changeStatus(appointmentId, newStatus) {
        const { doc, setDoc } = window.firebaseExports;
        const db = window.firebaseDB;
        const uid = Auth.getUid();

        try {
            if (typeof Demo !== 'undefined' && Demo.isActive()) {
                Demo.saveAppointment(appointmentId, { status: newStatus });
                const labels = {
                    confirmed: 'confirmado',
                    completed: 'realizado',
                    cancelled: 'cancelado',
                    scheduled: 'programado'
                };
                App.showToast(`Turno marcado como ${labels[newStatus] || newStatus} (Demo)`, 'success');
                this.render();
                return;
            }

            await setDoc(doc(db, 'users', uid, 'appointments', appointmentId), {
                status: newStatus,
                updatedAt: new Date().toISOString()
            }, { merge: true });

            Cache.invalidate(`appointments_${uid}`);

            const labels = {
                confirmed: 'confirmado',
                completed: 'realizado',
                cancelled: 'cancelado',
                scheduled: 'programado'
            };

            App.showToast(`Turno marcado como ${labels[newStatus] || newStatus}`, 'success');
            this.render();
        } catch (err) {
            console.error('[Appointments] Change status error:', err);
            App.showToast('Error al cambiar estado', 'danger');
        }
    },

    async cancel(appointmentId) {
        const appointment = await this.getById(appointmentId);
        if (!appointment) return;

        const patient = await Patients.getById(appointment.patientId);
        const patientName = patient ? patient.name : 'este paciente';

        const apptDateTime = new Date(appointment.date + 'T' + appointment.time);
        const now = new Date();
        const diffMinutes = (apptDateTime - now) / (1000 * 60);

        let message = `¿Cancelás el turno de ${patientName} el ${App.formatDateHuman(appointment.date)} a las ${appointment.time}?`;
        if (diffMinutes < 30 && diffMinutes > 0) {
            message = `¡Atención! Este turno es en ${Math.round(diffMinutes)} minutos. ${message}`;
        }

        const confirmed = await App.confirmAction(message, {
            confirmText: 'Cancelar turno',
            confirmColor: 'danger'
        });
        if (!confirmed) return;

        await this.changeStatus(appointmentId, 'cancelled');

        if (patient && patient.phone) {
            const sendWhatsApp = await App.confirmAction(
                `¿Enviar aviso de cancelación por WhatsApp a ${patientName}?`,
                {
                    confirmText: 'Enviar',
                    confirmColor: 'success',
                    iconClass: 'bi-whatsapp',
                    iconBg: 'bg-success bg-opacity-10 text-success',
                    title: 'Enviar WhatsApp'
                }
            );
            if (sendWhatsApp) {
                App.openWhatsApp(
                    patient.phone,
                    `Hola ${patientName}, le informamos que su turno del ${App.formatDateHuman(appointment.date)} a las ${appointment.time} ha sido cancelado. Si desea reprogramar, por favor comuníquese con nosotros. Disculpe las molestias.`
                );
            }
        }
    },

    getStatusLabel(status) {
        const labels = {
            scheduled: 'Programado',
            confirmed: 'Confirmado',
            completed: 'Realizado',
            cancelled: 'Cancelado'
        };
        return labels[status] || status;
    }
};
