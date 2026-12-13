// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * BILLING.JS - Sistema de suscripciones y pagos
 */

const Billing = {

    API_URL: 'https://mis-turnos-api.vercel.app/api',

    plans: {
        basic: {
            id: 'basic',
            name: 'Básico',
            price: 5000,
            priceUSD: 5,
            maxPatients: 25,
            maxUsers: 1,
            features: [
                '1 usuario',
                'Hasta 25 pacientes',
                'Turnos ilimitados',
                'WhatsApp manual'
            ]
        },
        professional: {
            id: 'professional',
            name: 'Profesional',
            price: 10000,
            priceUSD: 10,
            maxPatients: 50,
            maxUsers: 2,
            features: [
                'Hasta 2 usuarios',
                'Hasta 50 pacientes',
                'Turnos ilimitados',
                'Recordatorios automáticos',
                'Estadísticas básicas'
            ]
        },
        clinic: {
            id: 'clinic',
            name: 'Consultorio',
            price: 15000,
            priceUSD: 15,
            maxPatients: -1,
            maxUsers: 3,
            features: [
                'Hasta 3 usuarios',
                'Pacientes ilimitados',
                'Turnos ilimitados',
                'Recordatorios automáticos',
                'Agenda compartida',
                'Soporte prioritario'
            ]
        }
    },

    async getCurrentPlan(userId) {
        if (typeof Demo !== 'undefined' && Demo.isActive()) {
            const p = Demo.getProfile() || {};
            return {
                planId: p.planId || 'professional',
                trial: p.planTrial !== false,
                trialExpiry: p.planTrialExpiry || null,
                subscriptionStatus: p.subscriptionStatus || 'active'
            };
        }
        const { doc, getDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const docSnap = await getDoc(doc(db, 'users', userId));
            if (docSnap.exists()) {
                const data = docSnap.data();
                return {
                    planId: data.planId || 'basic',
                    trial: data.planTrial || false,
                    trialExpiry: data.planTrialExpiry || null,
                    courtesy: data.isCourtesy === true,
                    customMaxPatients: typeof data.customMaxPatients === 'number' ? data.customMaxPatients : null,
                    subscriptionStatus: data.subscriptionStatus || 'active'
                };
            }
            return { planId: 'basic', trial: false, courtesy: false, customMaxPatients: null, subscriptionStatus: 'active' };
        } catch (err) {
            console.error('[Billing] Error getting plan:', err);
            return { planId: 'basic', trial: false, courtesy: false, customMaxPatients: null, subscriptionStatus: 'active' };
        }
    },

    async isTrialExpired(userId) {
        const plan = await this.getCurrentPlan(userId);
        if (plan.courtesy) return false;
        if (!plan.trial || !plan.trialExpiry) return false;
        return new Date() > new Date(plan.trialExpiry);
    },

    async canAddPatient(userId) {
        const plan = await this.getCurrentPlan(userId);

        if (!plan.courtesy && plan.trial && plan.trialExpiry) {
            if (new Date() > new Date(plan.trialExpiry)) {
                return false;
            }
        }

        const planDetails = this.plans[plan.planId];
        if (!planDetails) return false;
        const effectiveMax = typeof plan.customMaxPatients === 'number' ? plan.customMaxPatients : planDetails.maxPatients;
        if (effectiveMax === -1) return true;

        if (typeof Demo !== 'undefined' && Demo.isActive()) {
            return Demo.getPatients().length < effectiveMax;
        }
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const snapshot = await getDocs(collection(db, 'users', userId, 'patients'));
            return snapshot.size < effectiveMax;
        } catch (err) {
            return true;
        }
    },

    async getPatientCount(userId) {
        if (typeof Demo !== 'undefined' && Demo.isActive()) {
            return Demo.getPatients().length;
        }
        const { collection, getDocs } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const snapshot = await getDocs(collection(db, 'users', userId, 'patients'));
            return snapshot.size;
        } catch (err) {
            return 0;
        }
    },

    getPlanBadge(planId) {
        const colors = {
            basic: 'secondary',
            professional: 'primary',
            clinic: 'success'
        };
        const plan = this.plans[planId];
        return `<span class="badge bg-${colors[planId] || 'secondary'}">${plan ? plan.name : 'Básico'}</span>`;
    },

    showUpgradeModal(reason) {
        document.getElementById('modalTitle').textContent = 'Mejorá tu plan';

        const user = Auth.getCurrentUser();

        let html = '';

        if (reason === 'trial_expired') {
            html += `
                <div class="alert alert-warning mb-4">
                    <i class="bi bi-exclamation-triangle me-2"></i>
                    <strong>Tu prueba gratuita expiró.</strong> Elegí un plan para seguir usando MisTurnos.
                </div>`;
        } else if (reason === 'limit_reached') {
            html += `
                <div class="alert alert-warning mb-4">
                    <i class="bi bi-exclamation-triangle me-2"></i>
                    <strong>Llegaste al límite de tu plan.</strong> Elegí un plan con más pacientes.
                </div>`;
        }

        html += `<div class="row g-3">`;

        for (const [key, plan] of Object.entries(this.plans)) {
            html += `
                <div class="col-md-4">
                    <div class="card h-100 border-0 shadow-sm">
                        <div class="card-body text-center">
                            <h5 class="card-title fw-bold">${plan.name}</h5>
                            <h3 class="text-primary">$${plan.price.toLocaleString('es-AR')}<small class="text-muted">/mes</small></h3>
                            <p class="text-muted small mb-2">~USD ${plan.priceUSD}/mes</p>
                            <ul class="list-unstyled text-start mt-3">
                                ${plan.features.map((f) => `<li class="mb-2"><i class="bi bi-check-circle text-success me-2"></i>${f}</li>`).join('')}
                            </ul>
                            <button class="btn btn-outline-primary w-100" onclick="Billing.selectPlan('${key}')">
                                Seleccionar
                            </button>
                        </div>
                    </div>
                </div>`;
        }

        html += `</div>`;

        document.getElementById('modalBody').innerHTML = html;
        document.getElementById('modalFooter').innerHTML = `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>`;

        const modal = new bootstrap.Modal(document.getElementById('appModal'));
        modal.show();
    },

    showCurrentPlan() {
        const user = Auth.getCurrentUser();
        if (!user) return;

        this.getCurrentPlan(Auth.getUid()).then(async (currentPlan) => {
            const planDetails = this.plans[currentPlan.planId];
            const patientCount = await this.getPatientCount(Auth.getUid());
            const maxPatients = typeof currentPlan.customMaxPatients === 'number'
                ? currentPlan.customMaxPatients
                : (planDetails ? planDetails.maxPatients : 25);
            const patientsText = maxPatients === -1 ? 'Ilimitados' : `${patientCount} / ${maxPatients}`;

            let trialInfo = '';
            if (currentPlan.courtesy) {
                trialInfo = `
                    <div class="alert alert-success mb-3">
                        <i class="bi bi-gift me-2"></i>
                        <strong>Acceso de cortesía activo:</strong> tu plan ${planDetails ? planDetails.name : 'Básico'} no tiene vencimiento.
                    </div>`;
            } else if (currentPlan.trial && currentPlan.trialExpiry) {
                const expiry = new Date(currentPlan.trialExpiry);
                const now = new Date();
                const daysLeft = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));

                if (daysLeft > 0) {
                    trialInfo = `
                        <div class="alert alert-info mb-3">
                            <i class="bi bi-clock me-2"></i>
                            <strong>Prueba gratuita:</strong> quedan ${daysLeft} días
                        </div>`;
                } else {
                    trialInfo = `
                        <div class="alert alert-warning mb-3">
                            <i class="bi bi-exclamation-triangle me-2"></i>
                            <strong>Tu prueba expiró.</strong> Elegí un plan para seguir usando.
                        </div>`;
                }
            }

            document.getElementById('modalTitle').textContent = 'Tu Plan';

            let html = `
                ${trialInfo}
                <div class="mb-4">
                    <h6 class="fw-bold">Plan actual: ${this.getPlanBadge(currentPlan.planId)}</h6>
                    <p class="text-muted small mb-1">
                        Pacientes: <strong>${patientsText}</strong>
                    </p>
                    <p class="text-muted small mb-0">
                        Estado: <span class="badge bg-${currentPlan.subscriptionStatus === 'active' ? 'success' : 'warning'}">${currentPlan.subscriptionStatus === 'active' ? 'Activo' : 'Pendiente'}</span>
                    </p>
                </div>
                <hr>
                <h6 class="fw-bold mb-3">Planes disponibles</h6>
                <div class="row g-3">`;

            for (const [key, plan] of Object.entries(this.plans)) {
                const isCurrent = key === currentPlan.planId;
                html += `
                    <div class="col-md-4">
                        <div class="card h-100 ${isCurrent ? 'border-primary' : 'border-0 shadow-sm'}">
                            <div class="card-body text-center">
                                <h5 class="card-title fw-bold">${plan.name}</h5>
                                <h3 class="text-primary">$${plan.price.toLocaleString('es-AR')}<small class="text-muted">/mes</small></h3>
                                <p class="text-muted small mb-2">~USD ${plan.priceUSD}/mes</p>
                                <ul class="list-unstyled text-start mt-3">
                                    ${plan.features.map((f) => `<li class="mb-2"><i class="bi bi-check-circle text-success me-2"></i>${f}</li>`).join('')}
                                </ul>
                                ${isCurrent ? `
                                    <button class="btn btn-secondary w-100" disabled>Plan Actual</button>
                                ` : `
                                    <button class="btn btn-outline-primary w-100" onclick="Billing.selectPlan('${key}')">
                                        Cambiar a ${plan.name}
                                    </button>
                                `}
                            </div>
                        </div>
                    </div>`;
            }

            html += `</div>`;

            document.getElementById('modalBody').innerHTML = html;
            document.getElementById('modalFooter').innerHTML = `
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>`;

            const modal = new bootstrap.Modal(document.getElementById('appModal'));
            modal.show();
        });
    },

    async selectPlan(planId) {
        if (typeof Demo !== 'undefined' && Demo.isActive()) {
            App.showToast('Estás en Modo Demo. Creá tu cuenta gratis para suscribirte a un plan.', 'info');
            return;
        }
        const user = Auth.getCurrentUser();
        const firebaseUser = window.firebaseAuth?.currentUser;
        if (!user || !firebaseUser) {
            App.showToast('Iniciá sesión para elegir un plan', 'warning');
            return;
        }

        const plan = this.plans[planId];
        if (!plan) return;

        try {
            App.showToast('Redirigiendo a Mercado Pago...', 'info');
            const idToken = await firebaseUser.getIdToken();

            const response = await fetch(`${this.API_URL}/create-checkout`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`
                },
                body: JSON.stringify({
                    planId: planId,
                    returnUrl: window.location.origin + window.location.pathname
                })
            });

            if (!response.ok && response.status >= 500) {
                throw new Error('server_error_checkout_' + response.status);
            }

            const data = await response.json();

            if (data.init_point) {
                window.location.href = data.init_point;
            } else {
                App.showToast(data.error || 'Error al crear el checkout', 'danger');
            }
        } catch (err) {
            console.error('[Billing] Error creating checkout:', err);
            if (typeof Monitor !== 'undefined') Monitor.reportServerIssue('billing.selectPlan', err);
            App.showToast('El servidor de pagos no responde en este momento. Intentá en unos minutos.', 'danger');
        }
    },

    async verifyPayment(paymentId) {
        const firebaseUser = window.firebaseAuth?.currentUser;
        if (!firebaseUser || !paymentId) {
            return { verified: false, reason: 'missing_auth_or_payment' };
        }

        try {
            const idToken = await firebaseUser.getIdToken();
            const response = await fetch(`${this.API_URL}/verify-payment`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`
                },
                body: JSON.stringify({ paymentId: String(paymentId) })
            });

            if (!response.ok && response.status >= 500) {
                throw new Error('server_error_verify_' + response.status);
            }

            return await response.json();
        } catch (err) {
            console.error('[Billing] Error verifying payment:', err);
            if (typeof Monitor !== 'undefined') Monitor.reportServerIssue('billing.verifyPayment', err);
            return { verified: false, reason: 'network_error' };
        }
    }
};
