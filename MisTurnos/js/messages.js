// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * MESSAGES.JS - Mensajes WhatsApp prearmados adaptables a la práctica
 */

const Messages = {

    /**
     * generateTemplates(ctx)
     * Genera las plantillas adaptadas al perfil (término, tono, presencial/online).
     */
    generateTemplates(ctx) {
        const { patientName, date, time, professionalName, term, isClose, isOnline, meetingLink } = ctx;
        const dateHuman = App.formatDateHuman(date);
        const termLabel = term.charAt(0).toUpperCase() + term.slice(1);

        const onlineNote = (isOnline && meetingLink)
            ? `\n\n💻 Podés conectarte con este enlace: ${meetingLink}`
            : (isOnline ? `\n\n💻 La ${term} será virtual por videollamada.` : '');

        const templates = {
            confirm: {
                label: `Confirmar ${term}`,
                icon: 'bi-check-circle',
                color: 'success',
                text: isClose
                    ? `Hola ${patientName}, te confirmo nuestra ${term} del ${dateHuman} a las ${time}.${onlineNote}\n\n¡Nos vemos!`
                    : `Hola ${patientName}, le confirmamos que su ${term} del ${dateHuman} a las ${time} con ${professionalName} está confirmado.${onlineNote}\n\n¡Lo esperamos!`
            },
            reminder: {
                label: `Recordatorio`,
                icon: 'bi-bell',
                color: 'info',
                text: isClose
                    ? `Hola ${patientName}, te recuerdo nuestra ${term} de mañana ${dateHuman} a las ${time}.${onlineNote}\n\nSi necesitás reprogramar, por favor avisame con anticipación. ¡Nos vemos!`
                    : `Hola ${patientName}, le recordamos que tiene un ${term} mañana ${dateHuman} a las ${time} con ${professionalName}.${onlineNote}\n\nSi necesita reprogramar, por favor comuníquese con anticipación.\n\n¡Lo esperamos!`
            },
            reschedule: {
                label: `Reprogramar ${term}`,
                icon: 'bi-arrow-repeat',
                color: 'warning',
                text: isClose
                    ? `Hola ${patientName}, ¿cómo estás? Necesito que reprogramemos nuestra ${term} del ${dateHuman} a las ${time}.\n\nPor favor avisame qué días y horarios te quedan cómodos. ¡Disculpá las molestias!`
                    : `Hola ${patientName}, le informamos que su ${term} del ${dateHuman} a las ${time} con ${professionalName} necesita ser reprogramado.\n\nPor favor, comuníquese con nosotros para acordar una nueva fecha y hora.\n\nDisculpe las molestias.`
            },
            cancelByProfessional: {
                label: `Cancelar ${term} (yo cancelo)`,
                icon: 'bi-x-circle',
                color: 'danger',
                text: isClose
                    ? `Hola ${patientName}, te informo que nuestra ${term} del ${dateHuman} a las ${time} ha sido cancelada.\n\nSi deseás reprogramar, por favor escribime cuando gustes. ¡Disculpá las molestias!`
                    : `Hola ${patientName}, le informamos que su ${term} del ${dateHuman} a las ${time} con ${professionalName} ha sido cancelado.\n\nSi desea reprogramar, por favor comuníquese con nosotros.\n\nDisculpe las molestias.`
            },
            cancelByPatient: {
                label: `Aviso: paciente canceló`,
                icon: 'bi-person-x',
                color: 'secondary',
                text: `Hola ${professionalName}, se informa que ${patientName} ha cancelado su ${term} del ${dateHuman} a las ${time}.\n\nEl horario ha sido liberado.`
            }
        };

        if (isOnline && meetingLink) {
            templates.meetingLink = {
                label: `Enviar link de videollamada`,
                icon: 'bi-camera-video',
                color: 'primary',
                text: isClose
                    ? `Hola ${patientName}, te comparto el enlace para nuestra ${term} de hoy a las ${time}:\n\n${meetingLink}\n\n¡Nos vemos en un ratito!`
                    : `Hola ${patientName}, le compartimos el enlace para su ${term} de hoy a las ${time}:\n\n${meetingLink}\n\n¡Lo esperamos!`
            };
        }

        return templates;
    },

    _activeMessages: {},

    /**
     * showModal(appointmentId)
     * Muestra el modal con los mensajes prearmados para un turno.
     */
    async showModal(appointmentId) {
        const appointment = await Appointments.getById(appointmentId);
        if (!appointment) {
            App.showToast('Turno no encontrado', 'danger');
            return;
        }

        const patient = await Patients.getById(appointment.patientId);
        const user = Auth.getCurrentUser();

        if (!patient || !user) {
            App.showToast('Error al cargar datos', 'danger');
            return;
        }

        const patientName = patient.name;
        const professionalName = user.name || 'el profesional';
        const date = appointment.date;
        const time = appointment.time;
        const term = user.appointmentTerm || 'turno';
        const isClose = user.messageTone === 'cercano';
        const isOnline = appointment.modality === 'online';
        const meetingLink = (isOnline && appointment.meetingLink) ? appointment.meetingLink : '';

        const ctx = { patientName, date, time, professionalName, term, isClose, isOnline, meetingLink };
        const templates = this.generateTemplates(ctx);
        this._activeMessages = templates;
        this._activePhone = patient.phone || '';

        document.getElementById('modalTitle').textContent = `Mensajes WhatsApp - ${patientName}`;

        let html = `
            <div class="mb-3">
                <p class="text-muted mb-2">Seleccioná un mensaje y copialo o envialo directamente por WhatsApp:</p>
                <div class="d-flex align-items-center p-2 rounded bg-light mb-3">
                    <i class="bi bi-person me-2"></i>
                    <strong>${App.escapeHtml(patientName)}</strong>
                    <span class="ms-2 text-muted">•</span>
                    <span class="ms-2">${App.formatDateHuman(date)} ${time}</span>
                    ${isOnline ? '<span class="badge bg-info bg-opacity-10 text-info ms-2"><i class="bi bi-camera-video me-1"></i>Online</span>' : ''}
                </div>
            </div>
            <div class="d-grid gap-2">`;

        for (const [key, msg] of Object.entries(templates)) {
            html += `
                <div class="card border-${msg.color}">
                    <div class="card-body">
                        <div class="d-flex justify-content-between align-items-start">
                            <div class="flex-grow-1">
                                <h6 class="card-title fw-bold text-${msg.color} mb-2">
                                    <i class="bi ${msg.icon} me-1"></i>${msg.label}
                                </h6>
                                <p class="card-text small text-muted mb-2" style="white-space: pre-line;">${App.escapeHtml(msg.text)}</p>
                            </div>
                        </div>
                        <div class="d-flex gap-2">
                            <button class="btn btn-${msg.color} btn-sm" onclick="Messages.copyKey(this, '${key}')">
                                <i class="bi bi-clipboard me-1"></i>Copiar
                            </button>
                            ${patient.phone ? `
                                <button class="btn btn-outline-success btn-sm" onclick="Messages.openKey('${key}')">
                                    <i class="bi bi-whatsapp me-1"></i>Abrir WhatsApp
                                </button>
                            ` : ''}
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

    copyKey(button, key) {
        const item = this._activeMessages[key];
        if (!item) return;

        navigator.clipboard.writeText(item.text).then(() => {
            const originalHTML = button.innerHTML;
            button.innerHTML = '<i class="bi bi-check me-1"></i>Copiado';
            button.classList.add('btn-outline-secondary');

            setTimeout(() => {
                button.innerHTML = originalHTML;
                button.classList.remove('btn-outline-secondary');
            }, 2000);

            App.showToast('Mensaje copiado al portapapeles', 'success');
        }).catch(() => {
            App.showToast('Error al copiar el mensaje', 'danger');
        });
    },

    openKey(key) {
        const item = this._activeMessages[key];
        if (!item || !this._activePhone) return;
        App.openWhatsApp(this._activePhone, item.text);
    },

    // Métodos heredados para retrocompatibilidad
    copyToClipboard(button, key, patientName, date, time, professionalName) {
        this.copyKey(button, key);
    },

    openWhatsApp(phone, key, patientName, date, time, professionalName) {
        this.openKey(key);
    }
};
