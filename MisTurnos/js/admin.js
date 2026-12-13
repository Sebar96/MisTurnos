// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * ADMIN.JS - Panel de administración
 */

const Admin = {

    async loadDashboard() {
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        document.getElementById('adminDate').textContent = new Date().toLocaleDateString('es-AR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

        try {
            const usersSnapshot = await getDocs(collection(db, 'users'));
            const users = usersSnapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

            document.getElementById('statActiveUsers').textContent = users.length;

            const todayStr = new Date().toISOString().split('T')[0];
            let totalTodayAppts = 0;
            let totalPatients = 0;

            for (const user of users) {
                try {
                    const apptsSnapshot = await getDocs(collection(db, 'users', user.id, 'appointments'));
                    apptsSnapshot.docs.forEach((doc) => {
                        const appt = doc.data();
                        if (appt.date === todayStr && appt.status !== 'cancelled') {
                            totalTodayAppts++;
                        }
                    });

                    const patientsSnapshot = await getDocs(collection(db, 'users', user.id, 'patients'));
                    totalPatients += patientsSnapshot.size;
                } catch (e) {
                }
            }

            document.getElementById('statTodayAppts').textContent = totalTodayAppts;
            document.getElementById('statTotalPatients').textContent = totalPatients;

            let recentErrors = [];
            try {
                const errorsSnapshot = await getDocs(collection(db, 'errors'));
                recentErrors = errorsSnapshot.docs.slice(0, 10).map((d) => ({ id: d.id, ...d.data() }));
                const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
                const errors24h = recentErrors.filter((e) => e.timestamp && e.timestamp.toDate && e.timestamp.toDate() > yesterday);
                document.getElementById('statErrors24h').textContent = errors24h.length;
            } catch (e) {
                document.getElementById('statErrors24h').textContent = '0';
            }

            const recentUsers = users.sort((a, b) => {
                const dateA = a.createdAt ? new Date(a.createdAt) : new Date(0);
                const dateB = b.createdAt ? new Date(b.createdAt) : new Date(0);
                return dateB - dateA;
            }).slice(0, 5);

            const recentUsersList = document.getElementById('adminRecentUsers');
            if (recentUsers.length === 0) {
                recentUsersList.innerHTML = '<div class="text-center text-muted py-4">No hay usuarios</div>';
            } else {
                recentUsersList.innerHTML = recentUsers.map((u) => `
                    <div class="list-group-item">
                        <div class="d-flex justify-content-between align-items-center">
                            <div>
                                <h6 class="mb-0 fw-bold">${u.name || 'Sin nombre'}</h6>
                                <small class="text-muted">${u.email}</small>
                                ${u.specialty ? `<small class="text-muted"> · ${u.specialty}</small>` : ''}
                            </div>
                            <small class="text-muted">${u.createdAt ? new Date(u.createdAt).toLocaleDateString('es-AR') : 'N/A'}</small>
                        </div>
                    </div>
                `).join('');
            }

            const recentErrorsList = document.getElementById('adminRecentErrors');
            if (recentErrors.length === 0) {
                recentErrorsList.innerHTML = '<div class="text-center text-muted py-4">No hay errores</div>';
            } else {
                recentErrorsList.innerHTML = recentErrors.map((err) => `
                    <div class="list-group-item">
                        <small class="text-danger fw-bold">${err.type || 'Error'}</small>
                        <p class="mb-0 small text-muted">${err.message || ''}</p>
                        <small class="text-muted">${err.userEmail || ''} · ${err.timestamp ? (typeof err.timestamp === 'string' ? new Date(err.timestamp).toLocaleString('es-AR') : (err.timestamp.toDate ? err.timestamp.toDate().toLocaleString('es-AR') : '')) : ''}</small>
                    </div>
                `).join('');
            }
        } catch (err) {
            console.error('[Admin] Load dashboard error:', err);
        }
    },

    _usersCache: [],
    _undoStack: [],

    _captureUserSnapshot(user) {
        return {
            userId: user.id,
            label: user.name || user.email || user.id,
            fields: {
                planId: user.planId || 'basic',
                isCourtesy: user.isCourtesy === true,
                planTrial: user.planTrial === true,
                planTrialExpiry: user.planTrialExpiry || null,
                subscriptionStatus: user.subscriptionStatus || 'active',
                customMaxPatients: typeof user.customMaxPatients === 'number' ? user.customMaxPatients : null,
                accountDisabled: user.accountDisabled === true,
                adminNote: user.adminNote || '',
                onboardingDone: user.onboardingDone === true
            }
        };
    },

    _pushUndoSnapshot(snapshot) {
        this._undoStack.push(snapshot);
        if (this._undoStack.length > 20) this._undoStack.shift();
        this._syncUndoButton();
    },

    _syncUndoButton() {
        const btn = document.getElementById('adminUndoBtn');
        if (btn) btn.classList.toggle('d-none', this._undoStack.length === 0);
    },

    async undoLastChange() {
        const snap = this._undoStack.pop();
        this._syncUndoButton();
        if (!snap) return;

        const { doc, setDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            await setDoc(doc(db, 'users', snap.userId), {
                ...snap.fields,
                updatedAt: new Date().toISOString()
            }, { merge: true });
            App.logActivity('admin_undo', `Deshizo último cambio sobre ${snap.label} (${snap.userId})`);
            App.showToast(`Se deshizo el cambio en ${snap.label}`, 'info');
            await this.loadUsers();
        } catch (err) {
            console.error('[Admin] Undo error:', err);
            this._undoStack.push(snap);
            this._syncUndoButton();
            App.showToast('Error al deshacer el cambio', 'danger');
        }
    },

    _getUserAccessMode(user) {
        if (user.accountDisabled) return 'disabled';
        if (user.isCourtesy) return 'courtesy';
        if (user.planTrial && user.planTrialExpiry) {
            return new Date() > new Date(user.planTrialExpiry) ? 'trial_expired' : 'trial_active';
        }
        return 'paid';
    },

    async loadUsers() {
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const usersSnapshot = await getDocs(collection(db, 'users'));
            this._usersCache = usersSnapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
            this._syncUndoButton();
            this.renderUsersTable();
        } catch (err) {
            console.error('[Admin] Load users error:', err);
        }
    },

    renderUsersTable() {
        const container = document.getElementById('adminUsersList');
        if (!container) return;

        const search = (document.getElementById('adminUserSearch')?.value || '').trim().toLowerCase();
        const filterMode = document.getElementById('adminUserFilter')?.value || 'all';

        const filtered = this._usersCache.filter((u) => {
            const matchesSearch = !search ||
                (u.name || '').toLowerCase().includes(search) ||
                (u.email || '').toLowerCase().includes(search) ||
                (u.specialty || '').toLowerCase().includes(search) ||
                (u.adminNote || '').toLowerCase().includes(search);
            if (!matchesSearch) return false;

            if (filterMode === 'all') return true;
            return this._getUserAccessMode(u) === filterMode;
        });

        if (filtered.length === 0) {
            container.innerHTML = '<div class="text-center text-muted py-4">No hay usuarios que coincidan</div>';
            return;
        }

        const planNames = { basic: 'Básico', professional: 'Profesional', clinic: 'Consultorio' };
        const planColors = { basic: 'secondary', professional: 'primary', clinic: 'success' };

        container.innerHTML = `
            <table class="table table-hover align-middle">
                <thead>
                    <tr>
                        <th>Nombre</th>
                        <th>Email</th>
                        <th>Plan / Acceso</th>
                        <th>Registro</th>
                        <th>Acciones</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map((u) => {
                        const planId = u.planId || 'basic';
                        const planLabel = planNames[planId] || 'Básico';
                        const planColor = planColors[planId] || 'secondary';
                        const mode = this._getUserAccessMode(u);
                        let accessBadge = '';
                        if (mode === 'disabled') {
                            accessBadge = '<span class="badge bg-danger ms-1">Suspendido</span>';
                        } else if (mode === 'courtesy') {
                            accessBadge = '<span class="badge bg-success-subtle text-success border border-success-subtle ms-1"><i class="bi bi-gift me-1"></i>Cortesía</span>';
                        } else if (mode === 'trial_active') {
                            const daysLeft = Math.ceil((new Date(u.planTrialExpiry) - new Date()) / 86400000);
                            accessBadge = `<span class="badge bg-info-subtle text-info border border-info-subtle ms-1">Prueba ${daysLeft}d</span>`;
                        } else if (mode === 'trial_expired') {
                            accessBadge = '<span class="badge bg-warning-subtle text-warning border border-warning-subtle ms-1">Prueba vencida</span>';
                        } else {
                            accessBadge = '<span class="badge bg-primary-subtle text-primary border border-primary-subtle ms-1">Activo</span>';
                        }

                        let limitNote = '';
                        if (typeof u.customMaxPatients === 'number') {
                            limitNote = `<div class="small text-muted">Tope: ${u.customMaxPatients === -1 ? 'Ilimitado' : u.customMaxPatients + ' pac.'}</div>`;
                        }

                        const uidAttr = App.escapeAttr(u.id);
                        const isSelf = Auth.getUid() === u.id;
                        const isDisabled = u.accountDisabled === true;

                        return `
                        <tr class="${isDisabled ? 'opacity-75' : ''}">
                            <td>
                                <div class="fw-semibold">${App.escapeHtml(u.name || 'Sin nombre')}</div>
                                <small class="text-muted">${App.escapeHtml(u.specialty || 'N/A')}</small>
                                ${u.adminNote ? `<div class="small text-primary"><i class="bi bi-sticky me-1"></i>${App.escapeHtml(u.adminNote)}</div>` : ''}
                            </td>
                            <td>${App.escapeHtml(u.email || '')}</td>
                            <td>
                                <span class="badge bg-${planColor}">${planLabel}</span>
                                ${accessBadge}
                                ${limitNote}
                            </td>
                            <td>${u.createdAt ? new Date(u.createdAt).toLocaleDateString('es-AR') : 'N/A'}</td>
                            <td>
                                <div class="d-flex gap-1 flex-wrap">
                                    <button class="btn btn-outline-secondary btn-sm" title="Ver ficha y respaldo" onclick="Admin.showUserDetailModal('${uidAttr}')">
                                        <i class="bi bi-eye"></i>
                                    </button>
                                    <button class="btn btn-outline-primary btn-sm" title="Control de plan, cortesía y límites" onclick="Admin.showManageAccessModal('${uidAttr}')">
                                        <i class="bi bi-sliders"></i>
                                    </button>
                                    ${!isSelf ? `
                                        <button class="btn btn-outline-${isDisabled ? 'success' : 'warning'} btn-sm" title="${isDisabled ? 'Reactivar cuenta' : 'Suspender cuenta'}" onclick="Admin.toggleSuspendUser('${uidAttr}')">
                                            <i class="bi bi-${isDisabled ? 'play-circle' : 'pause-circle'}"></i>
                                        </button>
                                        <button class="btn btn-outline-danger btn-sm" title="Eliminar usuario" onclick="Admin.deleteUser('${uidAttr}', '${App.escapeAttr(u.name || u.email || 'Usuario')}')">
                                            <i class="bi bi-trash"></i>
                                        </button>
                                    ` : ''}
                                </div>
                            </td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>`;
    },

    showManageAccessModal(userId) {
        const user = this._usersCache.find((u) => u.id === userId);
        if (!user) {
            App.showToast('Usuario no encontrado', 'warning');
            return;
        }

        const currentPlanId = user.planId || 'basic';
        let accessMode = 'paid';
        let trialDaysDefault = 30;
        if (user.isCourtesy) {
            accessMode = 'courtesy';
        } else if (user.planTrial) {
            accessMode = 'trial';
            if (user.planTrialExpiry) {
                const diff = Math.ceil((new Date(user.planTrialExpiry) - new Date()) / 86400000);
                trialDaysDefault = Math.max(0, diff);
            }
        }
        const customLimitVal = typeof user.customMaxPatients === 'number' ? String(user.customMaxPatients) : '';

        document.getElementById('modalTitle').textContent = `Control de acceso: ${user.name || user.email}`;
        document.getElementById('modalBody').innerHTML = `
            <div class="mb-3">
                <div class="small text-muted">${App.escapeHtml(user.email || '')} · UID: <code>${App.escapeHtml(user.id)}</code></div>
            </div>

            <div class="mb-3">
                <label class="form-label fw-semibold">Modo de acceso</label>
                <div class="d-grid gap-2">
                    <div class="form-check p-3 rounded border bg-body-tertiary">
                        <input class="form-check-input ms-0 me-2" type="radio" name="adminAccessMode" id="modeCourtesy" value="courtesy" ${accessMode === 'courtesy' ? 'checked' : ''} onchange="Admin._toggleTrialDaysField()">
                        <label class="form-check-label fw-semibold" for="modeCourtesy">
                            <i class="bi bi-gift text-success me-1"></i>Cortesía / Amigo (gratis, sin vencimiento)
                        </label>
                    </div>
                    <div class="form-check p-3 rounded border bg-body-tertiary">
                        <input class="form-check-input ms-0 me-2" type="radio" name="adminAccessMode" id="modeTrial" value="trial" ${accessMode === 'trial' ? 'checked' : ''} onchange="Admin._toggleTrialDaysField()">
                        <label class="form-check-label fw-semibold" for="modeTrial">
                            <i class="bi bi-clock text-info me-1"></i>Prueba gratuita (con vencimiento en días)
                        </label>
                        <div id="adminTrialDaysGroup" class="mt-2 ${accessMode !== 'trial' ? 'd-none' : ''}">
                            <div class="input-group input-group-sm">
                                <span class="input-group-text">Días desde hoy</span>
                                <input type="number" class="form-control" id="adminTrialDays" min="0" max="3650" value="${trialDaysDefault}">
                                <button type="button" class="btn btn-outline-secondary" onclick="document.getElementById('adminTrialDays').value=0">Vencer</button>
                                <button type="button" class="btn btn-outline-secondary" onclick="document.getElementById('adminTrialDays').value=30">30d</button>
                                <button type="button" class="btn btn-outline-secondary" onclick="document.getElementById('adminTrialDays').value=90">90d</button>
                            </div>
                        </div>
                    </div>
                    <div class="form-check p-3 rounded border bg-body-tertiary">
                        <input class="form-check-input ms-0 me-2" type="radio" name="adminAccessMode" id="modePaid" value="paid" ${accessMode === 'paid' ? 'checked' : ''} onchange="Admin._toggleTrialDaysField()">
                        <label class="form-check-label fw-semibold" for="modePaid">
                            <i class="bi bi-check-circle text-primary me-1"></i>Plan activo manual (sin vencimiento de prueba)
                        </label>
                    </div>
                </div>
            </div>

            <div class="row g-3 mb-3">
                <div class="col-md-6">
                    <label class="form-label fw-semibold">Plan asignado</label>
                    <select class="form-select" id="adminUserPlanId">
                        <option value="basic" ${currentPlanId === 'basic' ? 'selected' : ''}>Básico (estándar 25 pac.)</option>
                        <option value="professional" ${currentPlanId === 'professional' ? 'selected' : ''}>Profesional (estándar 50 pac.)</option>
                        <option value="clinic" ${currentPlanId === 'clinic' ? 'selected' : ''}>Consultorio (ilimitado)</option>
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label fw-semibold">Límite personalizado (opcional)</label>
                    <input type="number" class="form-control" id="adminCustomMaxPatients" min="-1" placeholder="Vacío = estándar del plan (-1 = ilim.)" value="${App.escapeAttr(customLimitVal)}">
                </div>
            </div>

            <div class="mb-2">
                <label class="form-label fw-semibold">Nota interna de Admin</label>
                <input type="text" class="form-control" id="adminUserNote" maxlength="120" placeholder="Ej: Amigo de la facu, tester iOS..." value="${App.escapeAttr(user.adminNote || '')}">
            </div>`;

        document.getElementById('modalFooter').innerHTML = `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="button" class="btn btn-primary" onclick="Admin.saveUserAccess('${App.escapeAttr(userId)}')">
                <i class="bi bi-check-circle me-1"></i>Guardar cambios
            </button>`;

        new bootstrap.Modal(document.getElementById('appModal')).show();
    },

    _toggleTrialDaysField() {
        const mode = document.querySelector('input[name="adminAccessMode"]:checked')?.value;
        const group = document.getElementById('adminTrialDaysGroup');
        if (group) group.classList.toggle('d-none', mode !== 'trial');
    },

    async saveUserAccess(userId) {
        const user = this._usersCache.find((u) => u.id === userId);
        if (!user) return;

        const mode = document.querySelector('input[name="adminAccessMode"]:checked')?.value || 'courtesy';
        const planId = document.getElementById('adminUserPlanId')?.value || 'basic';
        const customRaw = (document.getElementById('adminCustomMaxPatients')?.value || '').trim();
        const adminNote = App.sanitize((document.getElementById('adminUserNote')?.value || '').trim());

        let customMaxPatients = null;
        if (customRaw !== '') {
            const parsed = parseInt(customRaw, 10);
            if (!isNaN(parsed) && parsed >= -1) customMaxPatients = parsed;
        }

        const payload = {
            planId,
            isCourtesy: mode === 'courtesy',
            subscriptionStatus: 'active',
            customMaxPatients,
            adminNote,
            updatedAt: new Date().toISOString()
        };

        if (mode === 'trial') {
            const days = Math.max(0, parseInt(document.getElementById('adminTrialDays')?.value, 10) || 0);
            const expiry = new Date();
            if (days === 0) {
                expiry.setDate(expiry.getDate() - 1);
            } else {
                expiry.setDate(expiry.getDate() + days);
            }
            payload.planTrial = true;
            payload.planTrialExpiry = expiry.toISOString();
        } else {
            payload.planTrial = false;
            payload.planTrialExpiry = null;
        }

        const { doc, setDoc } = window.firebaseExports;
        const db = window.firebaseDB;
        const snapshot = this._captureUserSnapshot(user);

        try {
            await setDoc(doc(db, 'users', userId), payload, { merge: true });
            this._pushUndoSnapshot(snapshot);
            bootstrap.Modal.getInstance(document.getElementById('appModal'))?.hide();
            App.logActivity('admin_update_access', `Actualizó acceso (${mode}, plan=${planId}, customMax=${customMaxPatients}) para ${user.email || userId}`);
            App.showToast('Acceso actualizado (podés deshacerlo si querés)', 'success');
            this.loadUsers();
        } catch (err) {
            console.error('[Admin] Save user access error:', err);
            App.showToast('Error al actualizar acceso', 'danger');
        }
    },

    async toggleSuspendUser(userId) {
        const user = this._usersCache.find((u) => u.id === userId);
        if (!user) return;
        if (Auth.getUid() === userId) {
            App.showToast('No podés suspender tu propia cuenta de Admin', 'warning');
            return;
        }

        const willSuspend = user.accountDisabled !== true;
        const confirmed = await App.confirmAction(
            willSuspend
                ? `¿Suspender temporalmente a ${user.name || user.email}? No se borrarán sus datos y podés reactivarlo cuando quieras.`
                : `¿Reactivar la cuenta de ${user.name || user.email}?`,
            {
                confirmText: willSuspend ? 'Suspender' : 'Reactivar',
                confirmColor: willSuspend ? 'warning' : 'success'
            }
        );
        if (!confirmed) return;

        const { doc, setDoc } = window.firebaseExports;
        const db = window.firebaseDB;
        const snapshot = this._captureUserSnapshot(user);

        try {
            await setDoc(doc(db, 'users', userId), {
                accountDisabled: willSuspend,
                updatedAt: new Date().toISOString()
            }, { merge: true });
            this._pushUndoSnapshot(snapshot);
            App.logActivity(willSuspend ? 'admin_suspend_user' : 'admin_reactivate_user', `${willSuspend ? 'Suspendió' : 'Reactivó'} a ${user.email || userId}`);
            App.showToast(willSuspend ? 'Cuenta suspendida (reversible)' : 'Cuenta reactivada', 'info');
            this.loadUsers();
        } catch (err) {
            console.error('[Admin] Suspend toggle error:', err);
            App.showToast('Error al cambiar estado de la cuenta', 'danger');
        }
    },

    async showUserDetailModal(userId) {
        const user = this._usersCache.find((u) => u.id === userId);
        if (!user) return;

        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;
        let patientsCount = 0;
        let apptsCount = 0;

        try {
            const [pSnap, aSnap] = await Promise.all([
                getDocs(collection(db, 'users', userId, 'patients')),
                getDocs(collection(db, 'users', userId, 'appointments'))
            ]);
            patientsCount = pSnap.size;
            apptsCount = aSnap.size;
        } catch (e) {}

        const uidAttr = App.escapeAttr(userId);
        document.getElementById('modalTitle').textContent = `Ficha: ${user.name || user.email}`;
        document.getElementById('modalBody').innerHTML = `
            <div class="row g-2 small mb-3">
                <div class="col-6"><strong>Email:</strong> ${App.escapeHtml(user.email || '')}</div>
                <div class="col-6"><strong>Especialidad:</strong> ${App.escapeHtml(user.specialty || 'N/A')}</div>
                <div class="col-6"><strong>Pacientes:</strong> ${patientsCount}</div>
                <div class="col-6"><strong>Turnos:</strong> ${apptsCount}</div>
                <div class="col-6"><strong>Término:</strong> ${App.escapeHtml(user.appointmentTerm || 'turno')} (${App.escapeHtml(user.messageTone || 'formal')})</div>
                <div class="col-6"><strong>Duración / Horario:</strong> ${user.defaultDuration || 30}m (${user.workStart || '08:00'}–${user.workEnd || '20:00'})</div>
                <div class="col-12"><strong>Online:</strong> ${user.allowsOnline ? 'Sí (' + App.escapeHtml(user.onlineLink || 'sin link') + ')' : 'No'}</div>
                ${user.adminNote ? `<div class="col-12"><strong>Nota Admin:</strong> ${App.escapeHtml(user.adminNote)}</div>` : ''}
            </div>
            <div class="d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-outline-primary btn-sm" onclick="Admin.exportUserBackup('${uidAttr}')">
                    <i class="bi bi-download me-1"></i>Descargar respaldo JSON
                </button>
                <button type="button" class="btn btn-outline-secondary btn-sm" onclick="Admin.resetUserOnboarding('${uidAttr}')">
                    <i class="bi bi-signpost-2 me-1"></i>Reiniciar tutorial
                </button>
            </div>`;

        document.getElementById('modalFooter').innerHTML = `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>`;

        new bootstrap.Modal(document.getElementById('appModal')).show();
    },

    async exportUserBackup(userId) {
        const user = this._usersCache.find((u) => u.id === userId);
        if (!user) return;
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const [pSnap, aSnap] = await Promise.all([
                getDocs(collection(db, 'users', userId, 'patients')),
                getDocs(collection(db, 'users', userId, 'appointments'))
            ]);
            const payload = {
                exportedByAdmin: true,
                exportDate: new Date().toISOString(),
                profile: user,
                patients: pSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
                appointments: aSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `backup_${(user.email || userId).replace(/[^a-zA-Z0-9._-]/g, '_')}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            App.showToast('Respaldo descargado', 'success');
        } catch (err) {
            console.error('[Admin] Backup export error:', err);
            App.showToast('Error al exportar respaldo', 'danger');
        }
    },

    async resetUserOnboarding(userId) {
        const user = this._usersCache.find((u) => u.id === userId);
        if (!user) return;
        const { doc, setDoc } = window.firebaseExports;
        const db = window.firebaseDB;
        const snapshot = this._captureUserSnapshot(user);

        try {
            await setDoc(doc(db, 'users', userId), {
                onboardingDone: false,
                updatedAt: new Date().toISOString()
            }, { merge: true });
            this._pushUndoSnapshot(snapshot);
            App.logActivity('admin_reset_onboarding', `Reinició tutorial de ${user.email || userId}`);
            App.showToast('Tutorial reiniciado para ese usuario', 'success');
            this.loadUsers();
        } catch (err) {
            console.error('[Admin] Reset onboarding error:', err);
            App.showToast('Error al reiniciar tutorial', 'danger');
        }
    },

    async loadActivity() {
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        const container = document.getElementById('adminActivityList');
        container.innerHTML = '<div class="text-center text-muted py-4"><i class="bi bi-hourglass-split me-2"></i>Cargando actividad...</div>';

        try {
            const usersSnapshot = await getDocs(collection(db, 'users'));
            const users = usersSnapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

            if (users.length === 0) {
                container.innerHTML = '<div class="text-center text-muted py-4">No hay usuarios registrados</div>';
                return;
            }

            const rows = [];

            for (const user of users) {
                let patientCount = 0;
                let appointmentCount = 0;
                let lastActivity = null;

                try {
                    const patientsSnapshot = await getDocs(collection(db, 'users', user.id, 'patients'));
                    patientCount = patientsSnapshot.size;

                    const apptsSnapshot = await getDocs(collection(db, 'users', user.id, 'appointments'));
                    appointmentCount = apptsSnapshot.size;

                    apptsSnapshot.docs.forEach((doc) => {
                        const appt = doc.data();
                        const apptDate = appt.createdAt ? new Date(appt.createdAt) : (appt.date ? new Date(appt.date + 'T' + (appt.time || '00:00')) : null);
                        if (apptDate && (!lastActivity || apptDate > lastActivity)) {
                            lastActivity = apptDate;
                        }
                    });

                    patientsSnapshot.docs.forEach((doc) => {
                        const pat = doc.data();
                        const patDate = pat.createdAt ? new Date(pat.createdAt) : null;
                        if (patDate && (!lastActivity || patDate > lastActivity)) {
                            lastActivity = patDate;
                        }
                    });

                    if (user.updatedAt) {
                        const updDate = new Date(user.updatedAt);
                        if (!lastActivity || updDate > lastActivity) {
                            lastActivity = updDate;
                        }
                    }
                } catch (e) {}

                const planNames = { basic: 'Básico', professional: 'Profesional', clinic: 'Consultorio' };
                const planColors = { basic: 'secondary', professional: 'primary', clinic: 'success' };
                const planId = user.planId || 'basic';

                let lastActivityStr = 'Nunca';
                if (lastActivity) {
                    const diff = Date.now() - lastActivity.getTime();
                    const mins = Math.floor(diff / 60000);
                    const hours = Math.floor(diff / 3600000);
                    const days = Math.floor(diff / 86400000);

                    if (mins < 1) lastActivityStr = 'Ahora mismo';
                    else if (mins < 60) lastActivityStr = `Hace ${mins} min`;
                    else if (hours < 24) lastActivityStr = `Hace ${hours}h`;
                    else if (days < 7) lastActivityStr = `Hace ${days} días`;
                    else lastActivityStr = lastActivity.toLocaleDateString('es-AR');
                }

                rows.push({
                    name: user.name || 'Sin nombre',
                    email: user.email,
                    specialty: user.specialty || '',
                    planId,
                    isCourtesy: user.isCourtesy === true,
                    planName: planNames[planId] || 'Básico',
                    planColor: planColors[planId] || 'secondary',
                    patientCount,
                    appointmentCount,
                    lastActivity: lastActivity || new Date(0),
                    lastActivityStr
                });
            }

            rows.sort((a, b) => b.lastActivity - a.lastActivity);

            container.innerHTML = `
                <div class="table-responsive">
                    <table class="table table-hover align-middle">
                        <thead>
                            <tr>
                                <th>Usuario</th>
                                <th>Plan</th>
                                <th class="text-center">Pacientes</th>
                                <th class="text-center">Turnos</th>
                                <th>Última actividad</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows.map((r) => `
                                <tr>
                                    <td>
                                        <div class="fw-semibold">${r.name}</div>
                                        <small class="text-muted">${r.email}</small>
                                        ${r.specialty ? `<br><small class="text-muted">${r.specialty}</small>` : ''}
                                    </td>
                                    <td><span class="badge bg-${r.planColor}">${r.planName}</span>${r.isCourtesy ? ' <span class="badge bg-success-subtle text-success border border-success-subtle">Cortesía</span>' : ''}</td>
                                    <td class="text-center fw-bold">${r.patientCount}</td>
                                    <td class="text-center fw-bold">${r.appointmentCount}</td>
                                    <td><small>${r.lastActivityStr}</small></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="text-muted small mt-2">
                    ${rows.length} usuario${rows.length !== 1 ? 's' : ''} · 
                    ${rows.reduce((a, r) => a + r.patientCount, 0)} pacientes · 
                    ${rows.reduce((a, r) => a + r.appointmentCount, 0)} turnos
                </div>`;
        } catch (err) {
            console.error('[Admin] Load activity error:', err);
            container.innerHTML = '<div class="text-center text-muted py-4">Error al cargar actividad</div>';
        }

        this.loadAdminLogs();
        this.loadPayments();
    },

    async loadAdminLogs() {
        const container = document.getElementById('adminAuditLogs');
        if (!container) return;
        const { collection, getDocs, query, orderBy, limit } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const q = query(collection(db, 'activityLog'), orderBy('timestamp', 'desc'), limit(25));
            const snap = await getDocs(q);
            if (snap.empty) {
                container.innerHTML = '<div class="text-center text-muted py-3 small">Sin acciones registradas</div>';
                return;
            }
            const logs = snap.docs.map((d) => d.data());
            container.innerHTML = `
                <table class="table table-sm align-middle mb-0">
                    <thead><tr><th>Fecha</th><th>Acción</th><th>Detalle</th></tr></thead>
                    <tbody>
                        ${logs.map((l) => `
                            <tr>
                                <td><small class="text-muted">${l.timestamp ? new Date(l.timestamp).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}</small></td>
                                <td><span class="badge bg-secondary-subtle text-secondary">${App.escapeHtml(l.action || '')}</span></td>
                                <td><small>${App.escapeHtml(l.details || '')}</small></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>`;
        } catch (err) {
            console.error('[Admin] Audit logs error:', err);
            container.innerHTML = '<div class="text-center text-muted py-3 small">No se pudieron cargar los logs</div>';
        }
    },

    async loadPayments() {
        const container = document.getElementById('adminPaymentsList');
        if (!container) return;
        const { collection, getDocs, query, orderBy, limit } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const q = query(collection(db, 'payments'), orderBy('processedAt', 'desc'), limit(25));
            const snap = await getDocs(q);
            if (snap.empty) {
                container.innerHTML = '<div class="text-center text-muted py-3 small">Sin pagos registrados aún</div>';
                return;
            }
            const rows = snap.docs.map((d) => d.data());
            container.innerHTML = `
                <table class="table table-sm align-middle mb-0">
                    <thead><tr><th>Fecha</th><th>Plan</th><th>Monto</th><th>Origen</th></tr></thead>
                    <tbody>
                        ${rows.map((p) => `
                            <tr>
                                <td><small class="text-muted">${p.processedAt ? new Date(p.processedAt).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}</small></td>
                                <td><span class="badge bg-primary">${App.escapeHtml(p.planId || '')}</span></td>
                                <td class="fw-semibold">$${Number(p.amount || 0).toLocaleString('es-AR')}</td>
                                <td><small class="text-muted">${App.escapeHtml(p.source || '')}</small></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>`;
        } catch (err) {
            console.error('[Admin] Load payments error:', err);
            container.innerHTML = '<div class="text-center text-muted py-3 small">No se pudieron cargar los pagos</div>';
        }
    },

    async deleteUser(userId, userName) {
        if (Auth.getUid() === userId) {
            App.showToast('No podés eliminar tu propia cuenta de Admin', 'warning');
            return;
        }
        const confirmed = await App.confirmAction(
            `¿Eliminar definitivamente a ${userName}? Podés descargar un respaldo JSON desde 👁️ antes, o usar Suspender (⏸) para algo reversible.`,
            { confirmText: 'Eliminar definitivo', confirmColor: 'danger' }
        );
        if (!confirmed) return;

        const { doc, deleteDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            await deleteDoc(doc(db, 'users', userId));
            App.logActivity('admin_delete_user', `Eliminó usuario: ${userName} (${userId})`);
            App.showToast(`${userName} eliminado`, 'success');
            this.loadUsers();
        } catch (err) {
            console.error('[Admin] Delete user error:', err);
            App.showToast('Error al eliminar usuario', 'danger');
        }
    },

    async loadErrors() {
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const errorsSnapshot = await getDocs(collection(db, 'errors'));

            const container = document.getElementById('adminErrorsList');
            if (errorsSnapshot.empty) {
                container.innerHTML = '<div class="text-center text-muted py-4">No hay errores registrados</div>';
                return;
            }

            const errors = errorsSnapshot.docs.map((d) => {
                const err = d.data();
                let dateStr = 'N/A';
                if (err.timestamp) {
                    const date = typeof err.timestamp === 'string' ? new Date(err.timestamp) : (err.timestamp.toDate ? err.timestamp.toDate() : new Date(err.timestamp));
                    dateStr = date.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                }
                return { ...err, dateStr };
            }).sort((a, b) => {
                const dateA = a.timestamp ? new Date(a.timestamp) : new Date(0);
                const dateB = b.timestamp ? new Date(b.timestamp) : new Date(0);
                return dateB - dateA;
            });

            container.innerHTML = `
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <span class="text-muted">${errors.length} errores registrados</span>
                    <button class="btn btn-outline-danger btn-sm" onclick="Admin.clearErrors()">
                        <i class="bi bi-trash me-1"></i>Limpiar todo
                    </button>
                </div>
                <table class="table table-hover">
                    <thead>
                        <tr>
                            <th>Fecha y Hora</th>
                            <th>Tipo</th>
                            <th>Mensaje</th>
                            <th>Usuario</th>
                            <th>URL</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${errors.map((err) => `
                            <tr>
                                <td><small>${err.dateStr}</small></td>
                                <td><span class="badge bg-danger">${err.type || 'Error'}</span></td>
                                <td><small>${err.message || ''}</small></td>
                                <td><small>${err.userEmail || 'N/A'}</small></td>
                                <td><small class="text-muted text-truncate" style="max-width:150px;display:block;">${err.url || ''}</small></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>`;
        } catch (err) {
            console.error('[Admin] Load errors error:', err);
            document.getElementById('adminErrorsList').innerHTML = '<div class="text-center text-muted py-4">No hay errores registrados</div>';
        }
    },

    async clearErrors() {
        if (!confirm('¿Eliminar todos los errores registrados?')) return;

        const { collection, getDocs, doc, deleteDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const snapshot = await getDocs(collection(db, 'errors'));
            const deletes = snapshot.docs.map((d) => deleteDoc(doc(db, 'errors', d.id)));
            await Promise.all(deletes);
            App.logActivity('admin_clear_errors', `Eliminó ${snapshot.size} errores`);
            App.showToast('Errores eliminados', 'success');
            this.loadErrors();
            this.loadDashboard();
        } catch (err) {
            console.error('[Admin] Clear errors error:', err);
            App.showToast('Error al limpiar errores', 'danger');
        }
    },

    showTab(tab) {
        document.querySelectorAll('[id^="adminTab-"]').forEach((el) => el.classList.add('d-none'));
        document.getElementById('adminTab-' + tab).classList.remove('d-none');

        document.querySelectorAll('[data-admin-tab]').forEach((btn) => btn.classList.remove('active'));
        document.querySelector(`[data-admin-tab="${tab}"]`).classList.add('active');

        switch (tab) {
            case 'recent': this.loadDashboard(); break;
            case 'users': this.loadUsers(); break;
            case 'errors': this.loadErrors(); break;
            case 'controls': this.loadSystemCheck(); break;
            case 'activity': this.loadActivity(); break;
        }
    },

    async runSystemCheck() {
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        const healthContainer = document.getElementById('systemHealthList');
        healthContainer.innerHTML = '<div class="text-center text-muted py-4"><i class="bi bi-hourglass-split me-2"></i>Verificando...</div>';

        const checks = [];

        // 1. Firebase connection
        try {
            await getDocs(collection(db, 'users'));
            checks.push({ name: 'Firebase Firestore', status: 'ok', detail: 'Conectado' });
        } catch (err) {
            checks.push({ name: 'Firebase Firestore', status: 'error', detail: 'Error de conexión' });
        }

        // 2. Service Worker
        if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg && reg.active) {
                checks.push({ name: 'Service Worker', status: 'ok', detail: 'Activo (scope: ' + reg.scope + ')' });
            } else {
                checks.push({ name: 'Service Worker', status: 'warning', detail: 'No activo' });
            }
        } else {
            checks.push({ name: 'Service Worker', status: 'error', detail: 'No soportado' });
        }

        // 3. Authentication
        try {
            const auth = window.firebaseAuth;
            if (auth && auth.currentUser) {
                checks.push({ name: 'Authentication', status: 'ok', detail: 'Sesión activa' });
            } else {
                checks.push({ name: 'Authentication', status: 'warning', detail: 'No hay sesión activa' });
            }
        } catch (err) {
            checks.push({ name: 'Authentication', status: 'error', detail: 'Error' });
        }

        // 4. Cache
        if (typeof Cache !== 'undefined' && Cache._store) {
            const cacheSize = Object.keys(Cache._store).length;
            checks.push({ name: 'Caché en memoria', status: 'ok', detail: cacheSize + ' entradas' });
        } else {
            checks.push({ name: 'Caché en memoria', status: 'warning', detail: 'No disponible' });
        }

        // 5. Users count
        let totalUsers = 0;
        let totalPatients = 0;
        let totalAppointments = 0;
        let plans = { basic: 0, professional: 0, clinic: 0 };
        let trialsActive = 0;
        let trialsExpired = 0;

        try {
            const usersSnapshot = await getDocs(collection(db, 'users'));
            totalUsers = usersSnapshot.size;

            for (const userDoc of usersSnapshot.docs) {
                const userData = userDoc.data();

                // Plans distribution
                const planId = userData.planId || 'basic';
                plans[planId] = (plans[planId] || 0) + 1;

                // Trials
                if (userData.planTrial && userData.planTrialExpiry) {
                    if (new Date() > new Date(userData.planTrialExpiry)) {
                        trialsExpired++;
                    } else {
                        trialsActive++;
                    }
                }

                try {
                    const patientsSnapshot = await getDocs(collection(db, 'users', userDoc.id, 'patients'));
                    totalPatients += patientsSnapshot.size;

                    const apptsSnapshot = await getDocs(collection(db, 'users', userDoc.id, 'appointments'));
                    totalAppointments += apptsSnapshot.size;
                } catch (e) {}
            }

            checks.push({ name: 'Usuarios', status: 'ok', detail: totalUsers + ' registrados' });
            checks.push({ name: 'Pacientes', status: 'ok', detail: totalPatients + ' totales' });
            checks.push({ name: 'Turnos', status: 'ok', detail: totalAppointments + ' totales' });
        } catch (err) {
            checks.push({ name: 'Datos', status: 'error', detail: 'Error al contar' });
        }

        // 6. Errors
        let errors24h = 0;
        let errors7d = 0;

        try {
            const errorsSnapshot = await getDocs(collection(db, 'errors'));
            const now = new Date();
            const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
            const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

            errorsSnapshot.docs.forEach((doc) => {
                const err = doc.data();
                if (err.timestamp) {
                    const errDate = typeof err.timestamp === 'string' ? new Date(err.timestamp) : (err.timestamp.toDate ? err.timestamp.toDate() : new Date(err.timestamp));
                    if (errDate > dayAgo) errors24h++;
                    if (errDate > weekAgo) errors7d++;
                }
            });

            const errorStatus = errors24h > 5 ? 'warning' : 'ok';
            checks.push({ name: 'Errores (24h)', status: errorStatus, detail: errors24h + ' reportes' });
            checks.push({ name: 'Errores (7 días)', status: errors7d > 20 ? 'warning' : 'ok', detail: errors7d + ' reportes' });
        } catch (err) {
            checks.push({ name: 'Errores', status: 'error', detail: 'Error al contar' });
        }

        // Render health indicators
        this.renderHealthList(checks);

        // Render plan distribution
        this.renderPlanDistribution(plans, trialsActive, trialsExpired);

        // Save check to Firestore
        try {
            const { addDoc, collection: col } = window.firebaseExports;
            await addDoc(col(db, 'systemChecks'), {
                timestamp: new Date().toISOString(),
                totalUsers,
                totalPatients,
                totalAppointments,
                errors24h,
                errors7d,
                plans,
                trialsActive,
                trialsExpired,
                checks: checks.map(c => ({ name: c.name, status: c.status }))
            });
        } catch (err) {
            console.error('[Admin] Error saving check:', err);
        }

        // Update last check time
        document.getElementById('lastCheckTime').textContent = 'Ahora mismo';

        // Load history
        this.loadChecksHistory();
    },

    renderHealthList(checks) {
        const container = document.getElementById('systemHealthList');
        const statusIcons = {
            ok: '<i class="bi bi-check-circle-fill text-success"></i>',
            warning: '<i class="bi bi-exclamation-triangle-fill text-warning"></i>',
            error: '<i class="bi bi-x-circle-fill text-danger"></i>'
        };

        container.innerHTML = checks.map((check) => `
            <div class="d-flex align-items-center justify-content-between py-2 border-bottom" style="border-color: var(--border-color) !important;">
                <div class="d-flex align-items-center gap-2">
                    ${statusIcons[check.status]}
                    <span class="fw-semibold">${check.name}</span>
                </div>
                <span class="text-muted small">${check.detail}</span>
            </div>
        `).join('');
    },

    renderPlanDistribution(plans, trialsActive, trialsExpired) {
        const container = document.getElementById('planDistribution');
        const total = Object.values(plans).reduce((a, b) => a + b, 0);

        if (total === 0) {
            container.innerHTML = '<div class="text-center text-muted py-4">Sin usuarios</div>';
            return;
        }

        const planNames = { basic: 'Básico', professional: 'Profesional', clinic: 'Consultorio' };
        const planColors = { basic: 'secondary', professional: 'primary', clinic: 'success' };

        let html = '';

        for (const [key, count] of Object.entries(plans)) {
            if (count === 0) continue;
            const pct = Math.round((count / total) * 100);
            html += `
                <div class="mb-3">
                    <div class="d-flex justify-content-between mb-1">
                        <small class="fw-semibold">${planNames[key] || key}</small>
                        <small class="text-muted">${count} usuario${count !== 1 ? 's' : ''}</small>
                    </div>
                    <div class="progress" style="height: 8px;">
                        <div class="progress-bar bg-${planColors[key] || 'secondary'}" style="width: ${pct}%"></div>
                    </div>
                </div>`;
        }

        if (trialsActive > 0 || trialsExpired > 0) {
            html += `
                <hr>
                <div class="d-flex justify-content-between small">
                    <span><i class="bi bi-clock me-1"></i>Trials activos</span>
                    <span class="fw-semibold">${trialsActive}</span>
                </div>
                <div class="d-flex justify-content-between small">
                    <span><i class="bi bi-clock-history me-1"></i>Trials expirados</span>
                    <span class="fw-semibold">${trialsExpired}</span>
                </div>`;
        }

        container.innerHTML = html;
    },

    async loadChecksHistory() {
        const { collection, getDocs, query, orderBy, limit } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const q = query(collection(db, 'systemChecks'), orderBy('timestamp', 'desc'), limit(10));
            const snapshot = await getDocs(q);

            const container = document.getElementById('systemChecksHistory');
            if (snapshot.empty) {
                container.innerHTML = '<div class="text-center text-muted py-4">Sin controles anteriores</div>';
                return;
            }

            container.innerHTML = snapshot.docs.map((doc) => {
                const check = doc.data();
                const date = new Date(check.timestamp);
                const dateStr = date.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

                const allOk = check.checks && check.checks.every(c => c.status === 'ok');
                const statusBadge = allOk ? '<span class="badge bg-success">OK</span>' : '<span class="badge bg-warning">Con alertas</span>';

                return `
                    <div class="d-flex justify-content-between align-items-center py-2 border-bottom" style="border-color: var(--border-color) !important;">
                        <div>
                            <span class="fw-semibold">${dateStr}</span>
                            <span class="ms-2">${statusBadge}</span>
                        </div>
                        <small class="text-muted">${check.totalUsers || 0} usuarios · ${check.totalPatients || 0} pacientes · ${check.totalAppointments || 0} turnos</small>
                    </div>`;
            }).join('');
        } catch (err) {
            console.error('[Admin] Load checks history error:', err);
        }
    },

    async loadSystemCheck() {
        this.loadGlobalNotice();

        const { collection, getDocs, query, orderBy, limit } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const q = query(collection(db, 'systemChecks'), orderBy('timestamp', 'desc'), limit(1));
            const snapshot = await getDocs(q);

            if (!snapshot.empty) {
                const lastCheck = snapshot.docs[0].data();
                const date = new Date(lastCheck.timestamp);
                const dateStr = date.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                document.getElementById('lastCheckTime').textContent = dateStr;
            }

            this.loadChecksHistory();
        } catch (err) {
            console.error('[Admin] Load system check error:', err);
        }
    },

    async loadGlobalNotice() {
        const { doc, getDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const snap = await getDoc(doc(db, 'systemConfig', 'publicNotice'));
            const data = snap.exists() ? snap.data() : {};
            const activeEl = document.getElementById('adminNoticeActive');
            const msgEl = document.getElementById('adminNoticeMessage');
            const levelEl = document.getElementById('adminNoticeLevel');
            const badgeEl = document.getElementById('adminNoticeStatusBadge');

            const isActive = data.active === true && Boolean(data.message);
            if (activeEl) activeEl.checked = isActive;
            if (msgEl) msgEl.value = data.message || '';
            if (levelEl) levelEl.value = ['info', 'warning', 'danger'].includes(data.level) ? data.level : 'warning';
            if (badgeEl) {
                badgeEl.textContent = isActive ? 'Activo en vivo' : 'Apagado';
                badgeEl.className = `badge bg-${isActive ? 'success' : 'secondary'}`;
            }
        } catch (err) {
            console.error('[Admin] Load global notice error:', err);
        }
    },

    setNoticePreset(presetKey) {
        const presets = {
            maintenance: {
                message: 'Estamos realizando tareas de mantenimiento breve. En unos minutos todo volverá a la normalidad.',
                level: 'danger'
            },
            server_delay: {
                message: 'Estamos experimentando demoras temporales en el servidor. Tus datos guardados están seguros.',
                level: 'warning'
            },
            mp_delay: {
                message: 'El procesador de pagos (Mercado Pago) presenta demoras externas. Tu agenda sigue funcionando con normalidad.',
                level: 'info'
            }
        };
        const p = presets[presetKey];
        if (!p) return;

        const msgEl = document.getElementById('adminNoticeMessage');
        const levelEl = document.getElementById('adminNoticeLevel');
        const activeEl = document.getElementById('adminNoticeActive');
        if (msgEl) msgEl.value = p.message;
        if (levelEl) levelEl.value = p.level;
        if (activeEl) activeEl.checked = true;
    },

    async saveGlobalNotice() {
        const active = document.getElementById('adminNoticeActive')?.checked === true;
        const message = App.sanitize((document.getElementById('adminNoticeMessage')?.value || '').trim());
        const level = document.getElementById('adminNoticeLevel')?.value || 'warning';

        if (active && !message) {
            App.showToast('Escribí un mensaje o elegí una plantilla antes de activarlo', 'warning');
            return;
        }

        const { doc, setDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            await setDoc(doc(db, 'systemConfig', 'publicNotice'), {
                active,
                message,
                level,
                updatedAt: new Date().toISOString()
            }, { merge: true });

            App.logActivity('admin_global_notice', `${active ? 'Activó' : 'Actualizó/apagó'} aviso global (${level}): ${message || '(vacío)'}`);
            App.showToast(active ? 'Aviso global publicado en vivo' : 'Aviso global guardado (apagado)', 'success');
            this.loadGlobalNotice();
        } catch (err) {
            console.error('[Admin] Save global notice error:', err);
            App.showToast('Error al guardar el aviso global', 'danger');
        }
    },

    async disableGlobalNotice() {
        const { doc, setDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            await setDoc(doc(db, 'systemConfig', 'publicNotice'), {
                active: false,
                updatedAt: new Date().toISOString()
            }, { merge: true });

            const activeEl = document.getElementById('adminNoticeActive');
            if (activeEl) activeEl.checked = false;
            App.logActivity('admin_global_notice_off', 'Apagó el aviso global');
            App.showToast('Aviso global apagado', 'info');
            this.loadGlobalNotice();
        } catch (err) {
            console.error('[Admin] Disable global notice error:', err);
            App.showToast('Error al apagar el aviso global', 'danger');
        }
    }
};
