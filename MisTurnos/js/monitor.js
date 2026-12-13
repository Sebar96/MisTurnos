// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * MONITOR.JS - Sistema de monitoreo y alertas
 */

const Monitor = {

    _errorCount: 0,
    _lastAlertTime: null,
    _serverDegraded: false,
    _wasOffline: false,
    _recoveryTimer: null,
    _currentNoticeId: null,
    _noticeUnsub: null,

    initStatusWatch() {
        window.addEventListener('offline', () => {
            this._wasOffline = true;
            this._showConnectionBanner('offline');
        });

        window.addEventListener('online', () => {
            if (this._wasOffline || !this._serverDegraded) {
                this._wasOffline = false;
                this._showConnectionBanner('recovered_network');
                if (typeof App !== 'undefined' && typeof App.refreshCurrentView === 'function') {
                    App.refreshCurrentView();
                }
            }
            if (this._serverDegraded) {
                this.retryConnection(true);
            }
        });

        if (navigator.onLine === false) {
            this._wasOffline = true;
            this._showConnectionBanner('offline');
        }

        this.initGlobalNoticeListener();
    },

    _isConnectivityError(err) {
        if (!err) return false;
        const code = String(err.code || '').toLowerCase();
        const msg = String(err.message || err || '').toLowerCase();
        return (
            code.includes('unavailable') ||
            code.includes('deadline-exceeded') ||
            code.includes('network-request-failed') ||
            code.includes('internal') ||
            msg.includes('timeout') ||
            msg.includes('failed to fetch') ||
            msg.includes('networkerror') ||
            msg.includes('client is offline') ||
            msg.includes('server_error')
        );
    },

    reportServerIssue(source, err) {
        if (typeof Demo !== 'undefined' && Demo.isActive()) return;

        if (navigator.onLine === false) {
            this._wasOffline = true;
            this._showConnectionBanner('offline');
            return;
        }

        if (this._isConnectivityError(err)) {
            console.warn(`[Monitor] Server/network issue detected in ${source}:`, err);
            this._serverDegraded = true;
            this._showConnectionBanner('server_down');
        }
    },

    reportServerHealthy(silent = false) {
        if (!this._serverDegraded) return;
        this._serverDegraded = false;
        if (navigator.onLine === false) return;

        if (silent) {
            this._hideConnectionBanner();
            return;
        }

        this._showConnectionBanner('recovered_server');
        if (typeof App !== 'undefined' && typeof App.refreshCurrentView === 'function') {
            App.refreshCurrentView();
        }
    },

    _showConnectionBanner(state) {
        const banner = document.getElementById('connectionBanner');
        const textEl = document.getElementById('connectionBannerText');
        const retryBtn = document.getElementById('connectionRetryBtn');
        if (!banner || !textEl || !retryBtn) return;

        clearTimeout(this._recoveryTimer);
        banner.classList.remove('d-none', 'alert-warning', 'alert-danger', 'alert-success');

        if (state === 'offline') {
            banner.classList.add('alert-warning');
            textEl.innerHTML = '<i class="bi bi-wifi-off me-2"></i><strong>Sin conexión a internet:</strong> estás viendo datos en caché. Los cambios nuevos requieren conexión.';
            retryBtn.classList.add('d-none');
        } else if (state === 'server_down') {
            banner.classList.add('alert-danger');
            textEl.innerHTML = '<i class="bi bi-exclamation-octagon-fill me-2"></i><strong>El servidor no responde o presenta demoras.</strong> Tus datos guardados están seguros.';
            retryBtn.classList.remove('d-none');
            retryBtn.disabled = false;
            retryBtn.innerHTML = '<i class="bi bi-arrow-clockwise me-1"></i>Reintentar';
        } else if (state === 'recovered_network' || state === 'recovered_server') {
            banner.classList.add('alert-success');
            textEl.innerHTML = state === 'recovered_server'
                ? '<i class="bi bi-check-circle-fill me-2"></i><strong>Conexión con el servidor restablecida.</strong>'
                : '<i class="bi bi-wifi me-2"></i><strong>Conexión a internet restablecida.</strong>';
            retryBtn.classList.add('d-none');
            this._recoveryTimer = setTimeout(() => this._hideConnectionBanner(), 3500);
        }
    },

    _hideConnectionBanner() {
        const banner = document.getElementById('connectionBanner');
        if (banner) banner.classList.add('d-none');
    },

    async retryConnection(silentToast = false) {
        const retryBtn = document.getElementById('connectionRetryBtn');
        if (navigator.onLine === false) {
            this._showConnectionBanner('offline');
            if (!silentToast && typeof App !== 'undefined') {
                App.showToast('Tu dispositivo sigue sin conexión a internet', 'warning');
            }
            return;
        }

        if (retryBtn) {
            retryBtn.disabled = true;
            retryBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Verificando...';
        }

        try {
            const { doc, getDoc } = window.firebaseExports;
            await Promise.race([
                getDoc(doc(window.firebaseDB, 'systemConfig', 'publicNotice')),
                new Promise((_, rej) => setTimeout(() => rej(new Error('timeout ping')), 5000))
            ]);
            this._serverDegraded = true;
            this.reportServerHealthy(false);
        } catch (err) {
            this._serverDegraded = true;
            this._showConnectionBanner('server_down');
            if (!silentToast && typeof App !== 'undefined') {
                App.showToast('El servidor sigue sin responder. Intentá en unos instantes.', 'warning');
            }
        }
    },

    initGlobalNoticeListener() {
        if (!window.firebaseExports || !window.firebaseDB) return;
        const { doc, onSnapshot } = window.firebaseExports;
        if (typeof onSnapshot !== 'function') return;

        try {
            if (this._noticeUnsub) this._noticeUnsub();
            this._noticeUnsub = onSnapshot(
                doc(window.firebaseDB, 'systemConfig', 'publicNotice'),
                (snap) => {
                    this.reportServerHealthy(true);
                    if (!snap.exists()) {
                        this._renderGlobalNotice(null);
                        return;
                    }
                    this._renderGlobalNotice(snap.data());
                },
                (err) => {
                    this.reportServerIssue('global_notice_listener', err);
                }
            );
        } catch (err) {
            console.warn('[Monitor] Global notice listener error:', err);
        }
    },

    _renderGlobalNotice(data) {
        const banner = document.getElementById('globalNoticeBanner');
        const textEl = document.getElementById('globalNoticeText');
        const closeBtn = document.getElementById('globalNoticeCloseBtn');
        if (!banner || !textEl || !closeBtn) return;

        if (!data || data.active !== true || !data.message) {
            this._currentNoticeId = null;
            banner.classList.add('d-none');
            return;
        }

        const level = ['info', 'warning', 'danger'].includes(data.level) ? data.level : 'warning';
        const noticeId = `${data.updatedAt || ''}_${data.message}`;
        this._currentNoticeId = noticeId;

        if (level !== 'danger' && sessionStorage.getItem('dismissed_notice_id') === noticeId) {
            banner.classList.add('d-none');
            return;
        }

        const icons = {
            info: 'bi-info-circle-fill',
            warning: 'bi-exclamation-triangle-fill',
            danger: 'bi-cone-striped'
        };

        banner.classList.remove('d-none', 'alert-info', 'alert-warning', 'alert-danger');
        banner.classList.add(`alert-${level}`);
        const safeMsg = typeof App !== 'undefined' ? App.escapeHtml(data.message) : data.message;
        textEl.innerHTML = `<i class="bi ${icons[level]} me-2"></i>${safeMsg}`;
        closeBtn.classList.toggle('d-none', level === 'danger');
    },

    dismissGlobalNotice() {
        if (this._currentNoticeId) {
            sessionStorage.setItem('dismissed_notice_id', this._currentNoticeId);
        }
        const banner = document.getElementById('globalNoticeBanner');
        if (banner) banner.classList.add('d-none');
    },

    /**
     * logError(type, message, details)
     * Registra un error en Firestore.
     */
    async logError(type, message, details = null) {
        const { addDoc, collection } = window.firebaseExports;
        const db = window.firebaseDB;
        const user = Auth.getCurrentUser();

        try {
            await addDoc(collection(db, 'errors'), {
                type: type,
                message: message,
                details: details,
                userEmail: user ? user.email : 'unknown',
                userId: Auth.getUid(),
                timestamp: new Date().toISOString(),
                url: window.location.href
            });

            this._errorCount++;
            this.checkAlertThreshold();
        } catch (err) {
            console.error('[Monitor] Error logging error:', err);
        }
    },

    /**
     * checkAlertThreshold()
     * Si hay más de 3 errores en 1 hora, envía alerta.
     */
    checkAlertThreshold() {
        const now = new Date();
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

        // Si ya se envió alerta hace menos de 1 hora, no enviar otra
        if (this._lastAlertTime && this._lastAlertTime > oneHourAgo) {
            return;
        }

        if (this._errorCount >= 3) {
            this.sendAlert();
            this._lastAlertTime = now;
            this._errorCount = 0;
        }
    },

    /**
     * sendAlert()
     * Envía alerta por email (simulado por ahora).
     * En producción, usaría un servicio como EmailJS o un Cloud Function.
     */
    sendAlert() {
        console.warn('[Monitor] ALERT: More than 3 errors in the last hour!');
        // TODO: Implementar envío de email con EmailJS o Cloud Function
        // Por ahora solo mostramos en consola
    },

    /**
     * getErrors(limit)
     * Obtiene los últimos errores registrados.
     */
    async getErrors(limit = 50) {
        const { collection, getDocs, query, orderBy, limit: limitQuery } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            const q = query(
                collection(db, 'errors'),
                orderBy('timestamp', 'desc'),
                limitQuery(limit)
            );
            const snapshot = await getDocs(q);
            return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch (err) {
            console.error('[Monitor] Error getting errors:', err);
            return [];
        }
    },

    /**
     * getErrorsCount(hours)
     * Cuenta errores en las últimas X horas.
     */
    async getErrorsCount(hours = 24) {
        const errors = await this.getErrors(100);
        const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);

        return errors.filter((e) => {
            if (!e.timestamp) return false;
            const errorDate = new Date(e.timestamp);
            return errorDate > cutoff;
        }).length;
    }
};

// Interceptar errores globales
window.addEventListener('error', (event) => {
    // Ignorar errores cross-origin genéricos ("Script error") del SDK Firebase
    const msg = event.message || '';
    if (msg === 'Script error.' && (!event.filename || event.filename.includes('gstatic.com'))) {
        return;
    }
    Monitor.logError('JavaScript Error', msg || 'Unknown error', {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno
    });
});

window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = (reason && reason.message) ? reason.message : (typeof reason === 'string' ? reason : '');
    if (!msg || msg.includes('firebase') || msg.includes('Firebase')) return;
    Monitor.logError('Unhandled Promise Rejection', msg || 'Unknown error');
});
