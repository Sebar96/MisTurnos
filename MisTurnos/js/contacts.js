// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * CONTACTS.JS - Importación y sincronización con Agenda del Teléfono / WhatsApp
 * - Android (Chrome/Edge PWA): Contact Picker API nativa (navigator.contacts)
 * - iPhone / PC / Universal: Importación de archivos .vcf (vCard) y .csv (Google Contacts)
 * - Exportación inversa: Guardar paciente(s) en la agenda del celular (.vcf)
 */

const Contacts = {

    _candidates: [],
    _source: 'picker',
    _planInfo: null,

    /**
     * isNativePickerSupported()
     * Detecta si el navegador soporta la Contact Picker API (Android Chrome / Edge en HTTPS o localhost).
     */
    isNativePickerSupported() {
        return ('contacts' in navigator) && ('ContactsManager' in window);
    },

    /**
     * cleanString(str)
     * Elimina caracteres invisibles bidireccionales que suelen traer los números de WhatsApp/Android.
     */
    cleanString(str) {
        if (!str) return '';
        return String(str)
            .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    },

    /**
     * cleanPhone(phone)
     * Limpia un teléfono manteniendo formato legible y válido para WhatsApp.
     */
    cleanPhone(phone) {
        const cleaned = this.cleanString(phone);
        if (!cleaned) return '';
        // Conserva '+' inicial si existe y dígitos/espacios/guiones limpios
        const hasPlus = cleaned.startsWith('+');
        const digits = cleaned.replace(/[^\d]/g, '');
        if (!digits) return '';
        return hasPlus ? `+${digits}` : digits;
    },

    /**
     * normalizePhoneKey(phone)
     * Devuelve una clave de dígitos para detectar duplicados aunque cambie el formato (+54 9, guiones, espacios).
     */
    normalizePhoneKey(phone) {
        const digits = String(phone || '').replace(/[^\d]/g, '');
        if (!digits) return '';
        return digits.length > 8 ? digits.slice(-8) : digits;
    },

    /**
     * getQuotaInfo()
     * Consulta cuántos pacientes más permite agregar el plan actual del profesional.
     */
    async getQuotaInfo() {
        const uid = Auth.getUid();
        const existingPatients = await Patients.getAll();
        const existingKeys = new Set(
            existingPatients.map((p) => this.normalizePhoneKey(p.phone)).filter(Boolean)
        );

        let maxPatients = -1;
        let trialExpired = false;
        let planName = 'Consultorio';

        if (typeof Billing !== 'undefined' && uid) {
            try {
                const plan = await Billing.getCurrentPlan(uid);
                const planDetails = Billing.plans[plan.planId] || Billing.plans.basic;
                planName = planDetails ? planDetails.name : 'Básico';

                if (!plan.courtesy && plan.trial && plan.trialExpiry && new Date() > new Date(plan.trialExpiry)) {
                    trialExpired = true;
                }

                maxPatients = typeof plan.customMaxPatients === 'number'
                    ? plan.customMaxPatients
                    : (planDetails ? planDetails.maxPatients : 25);
            } catch (e) {
                console.warn('[Contacts] No se pudo verificar cuota de plan:', e);
            }
        }

        const remaining = maxPatients === -1
            ? Infinity
            : Math.max(0, maxPatients - existingPatients.length);

        return {
            existingCount: existingPatients.length,
            existingKeys,
            maxPatients,
            remaining,
            trialExpired,
            planName
        };
    },

    /**
     * showModal()
     * Abre el modal principal de sincronización/importación de contactos.
     */
    async showModal() {
        this._candidates = [];
        this._planInfo = await this.getQuotaInfo();

        const supportsPicker = this.isNativePickerSupported();
        const isIos = typeof App !== 'undefined' && App.isIosBrowser ? App.isIosBrowser() : false;

        document.getElementById('modalTitle').textContent = 'Sincronizar Contactos (WhatsApp / Celular)';

        const quotaBadge = this._planInfo.maxPatients === -1
            ? `<span class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25">Plan ${App.escapeHtml(this._planInfo.planName)} · Pacientes ilimitados</span>`
            : `<span class="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25">Plan ${App.escapeHtml(this._planInfo.planName)} · ${this._planInfo.existingCount}/${this._planInfo.maxPatients} pacientes (${this._planInfo.remaining} disponibles)</span>`;

        const trialWarning = this._planInfo.trialExpired ? `
            <div class="alert alert-warning py-2 small mb-3">
                <i class="bi bi-exclamation-triangle me-1"></i>
                Tu prueba gratuita venció. Actualizá tu plan para poder importar nuevos pacientes.
            </div>` : '';

        const androidSection = supportsPicker ? `
            <div class="card border-primary mb-3">
                <div class="card-body">
                    <div class="d-flex align-items-start gap-3">
                        <div class="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center flex-shrink-0" style="width:44px;height:44px;">
                            <i class="bi bi-phone-vibrate fs-5"></i>
                        </div>
                        <div class="flex-grow-1">
                            <h6 class="fw-bold mb-1">Elegir directo desde tu celular</h6>
                            <p class="small text-muted mb-2">
                                Abre la agenda de tu teléfono (la misma que usa WhatsApp) para que tildes únicamente a tus pacientes.
                            </p>
                            <button type="button" class="btn btn-primary btn-sm" onclick="Contacts.pickFromDevice()" ${this._planInfo.trialExpired ? 'disabled' : ''}>
                                <i class="bi bi-person-plus me-1"></i>Abrir contactos del teléfono
                            </button>
                        </div>
                    </div>
                </div>
            </div>` : `
            <div class="alert alert-info py-2 px-3 small mb-3">
                <i class="bi bi-info-circle me-1"></i>
                ${isIos
                    ? '<strong>En iPhone / Safari:</strong> Apple no permite abrir la agenda directo desde una web. Usá la opción de abajo con un archivo <strong>.vcf</strong> (desde Contactos → Exportar o Compartir contacto) o desde <strong>Google Contacts</strong>.'
                    : '<strong>Selector directo del teléfono:</strong> disponible al abrir la PWA en <strong>Android (Chrome/Edge)</strong>. Desde esta pantalla podés importar igual con un archivo <strong>.vcf</strong> o <strong>.csv</strong>.'}
            </div>`;

        document.getElementById('modalBody').innerHTML = `
            <div class="mb-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
                <small class="text-muted">Traé pacientes de tu agenda sin mezclar contactos personales.</small>
                ${quotaBadge}
            </div>
            ${trialWarning}
            ${androidSection}

            <div class="card border-0 shadow-sm mb-3" style="background: var(--bg-body);">
                <div class="card-body">
                    <div class="d-flex align-items-start gap-3">
                        <div class="rounded-circle bg-success bg-opacity-10 text-success d-flex align-items-center justify-content-center flex-shrink-0" style="width:44px;height:44px;">
                            <i class="bi bi-file-earmark-person fs-5"></i>
                        </div>
                        <div class="flex-grow-1">
                            <h6 class="fw-bold mb-1">Importar archivo de contactos (.vcf o .csv)</h6>
                            <p class="small text-muted mb-2">
                                Funciona en <strong>Android, iPhone y PC</strong>. Podés exportar tus contactos desde Google Contacts o la app Contactos y elegir aquí cuáles son pacientes.
                            </p>
                            <label class="btn btn-outline-success btn-sm mb-0 ${this._planInfo.trialExpired ? 'disabled' : ''}" style="cursor:pointer;">
                                <i class="bi bi-upload me-1"></i>Seleccionar archivo .vcf / .csv
                                <input type="file" id="contactsFileInput" accept=".vcf,.vcard,.csv,text/vcard,text/x-vcard,text/csv" onchange="Contacts.handleFileUpload(event)" style="display:none" ${this._planInfo.trialExpired ? 'disabled' : ''}>
                            </label>
                        </div>
                    </div>
                </div>
            </div>

            <div class="card border-0 shadow-sm" style="background: var(--bg-body);">
                <div class="card-body">
                    <div class="d-flex align-items-start gap-3">
                        <div class="rounded-circle bg-secondary bg-opacity-10 text-secondary d-flex align-items-center justify-content-center flex-shrink-0" style="width:44px;height:44px;">
                            <i class="bi bi-download fs-5"></i>
                        </div>
                        <div class="flex-grow-1">
                            <h6 class="fw-bold mb-1">Guardar tus pacientes en el celular</h6>
                            <p class="small text-muted mb-2">
                                Descargá tus pacientes de MisTurnos en un archivo <strong>.vcf</strong> para agendarlos en tu teléfono y ver sus nombres en WhatsApp.
                            </p>
                            <button type="button" class="btn btn-outline-secondary btn-sm" onclick="Contacts.exportAllPatientsVCard()">
                                <i class="bi bi-person-vcard me-1"></i>Descargar agenda (.vcf)
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('modalFooter').innerHTML = `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
        `;

        const modalEl = document.getElementById('appModal');
        const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        modal.show();
    },

    /**
     * pickFromDevice()
     * Invoca la Contact Picker API nativa en Android Chrome/Edge.
     */
    async pickFromDevice() {
        if (this._planInfo && this._planInfo.trialExpired) {
            if (typeof Billing !== 'undefined') Billing.showUpgradeModal('trial_expired');
            return;
        }
        if (!this.isNativePickerSupported()) {
            App.showToast('Tu navegador no soporta el selector directo. Usá la importación .vcf / .csv.', 'info');
            return;
        }

        try {
            let props = ['name', 'tel', 'email'];
            if (typeof navigator.contacts.getProperties === 'function') {
                const supported = await navigator.contacts.getProperties();
                props = props.filter((p) => supported.includes(p));
            }

            if (props.length === 0) {
                App.showToast('No hay propiedades de contacto disponibles en este dispositivo.', 'warning');
                return;
            }

            const picked = await navigator.contacts.select(props, { multiple: true });
            if (!picked || picked.length === 0) {
                return;
            }

            const parsed = picked.map((c) => {
                const name = this.cleanString(Array.isArray(c.name) ? c.name[0] : (c.name || ''));
                const rawTel = Array.isArray(c.tel) ? (c.tel.find((t) => this.cleanPhone(t)) || '') : (c.tel || '');
                const phone = this.cleanPhone(rawTel);
                const email = this.cleanString(Array.isArray(c.email) ? c.email[0] : (c.email || ''));
                return { name, phone, email };
            }).filter((c) => c.name || c.phone);

            if (parsed.length === 0) {
                App.showToast('Los contactos elegidos no tenían nombre ni teléfono.', 'warning');
                return;
            }

            this._source = 'picker';
            await this.prepareAndRenderPreview(parsed);
        } catch (err) {
            if (err && err.name === 'AbortError') return;
            console.error('[Contacts] Error en Contact Picker:', err);
            App.showToast('No se pudo abrir la agenda del teléfono. Probá importando un archivo .vcf.', 'warning');
        }
    },

    /**
     * handleFileUpload(event)
     * Lee un archivo .vcf (vCard) o .csv y muestra la vista previa seleccionable.
     */
    handleFileUpload(event) {
        const file = event.target.files && event.target.files[0];
        if (!file) return;

        const fileName = (file.name || '').toLowerCase();
        const reader = new FileReader();

        reader.onload = async (e) => {
            try {
                const content = String(e.target.result || '');
                let parsed = [];

                if (fileName.endsWith('.csv')) {
                    parsed = this.parseCSV(content);
                } else {
                    parsed = this.parseVCard(content);
                }

                if (parsed.length === 0) {
                    App.showToast('No se encontraron contactos válidos en ese archivo.', 'warning');
                    return;
                }

                this._source = 'file';
                await this.prepareAndRenderPreview(parsed);
            } catch (err) {
                console.error('[Contacts] Error al leer archivo de contactos:', err);
                App.showToast('No pudimos leer el archivo. Verificá que sea un .vcf o .csv válido.', 'danger');
            }
        };

        reader.readAsText(file, 'UTF-8');
        event.target.value = '';
    },

    /**
     * decodeQuotedPrintable(input)
     * Decodifica texto QUOTED-PRINTABLE UTF-8 común en archivos vCard 2.1 de Android/Samsung.
     */
    decodeQuotedPrintable(input) {
        if (!input) return '';
        const unfolded = input.replace(/=\r?\n/g, '');
        const bytes = [];
        for (let i = 0; i < unfolded.length; i++) {
            if (unfolded[i] === '=' && i + 2 < unfolded.length && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
                bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
                i += 2;
            } else {
                const code = unfolded.charCodeAt(i);
                if (code < 128) {
                    bytes.push(code);
                } else {
                    const encoded = new TextEncoder().encode(unfolded[i]);
                    encoded.forEach((b) => bytes.push(b));
                }
            }
        }
        try {
            return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
        } catch (e) {
            return unfolded;
        }
    },

    /**
     * parseVCard(text)
     * Parsea archivos vCard 2.1, 3.0 y 4.0 (.vcf).
     */
    parseVCard(text) {
        // Unfold RFC lines (líneas que empiezan con espacio o tab) y soft line breaks QP
        const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const blocks = normalized.split(/BEGIN:VCARD/i).slice(1);
        const results = [];

        for (const rawBlock of blocks) {
            const endIdx = rawBlock.search(/END:VCARD/i);
            const block = endIdx !== -1 ? rawBlock.slice(0, endIdx) : rawBlock;

            // Desplegar líneas continuadas (espacio/tab inicial o '=' final de quoted-printable)
            const rawLines = block.split('\n');
            const lines = [];
            for (const line of rawLines) {
                if ((line.startsWith(' ') || line.startsWith('\t')) && lines.length > 0) {
                    lines[lines.length - 1] += line.slice(1);
                } else if (lines.length > 0 && /QUOTED-PRINTABLE/i.test(lines[lines.length - 1]) && lines[lines.length - 1].endsWith('=')) {
                    lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + line;
                } else if (line.trim()) {
                    lines.push(line);
                }
            }

            let fn = '';
            let nFallback = '';
            let phones = [];
            let email = '';

            for (const line of lines) {
                const colonIdx = line.indexOf(':');
                if (colonIdx === -1) continue;

                const meta = line.slice(0, colonIdx).toUpperCase();
                let value = line.slice(colonIdx + 1);

                const isQP = meta.includes('QUOTED-PRINTABLE');
                if (isQP) {
                    value = this.decodeQuotedPrintable(value);
                }

                // Quitar prefijo de grupo iOS (ej: "item1.TEL")
                const key = meta.split(';')[0].replace(/^ITEM\d+\./, '');

                if (key === 'FN') {
                    fn = this.cleanString(value.replace(/\\,/g, ',').replace(/\\;/g, ';'));
                } else if (key === 'N' && !nFallback) {
                    const parts = value.split(';').map((s) => this.cleanString(s.replace(/\\,/g, ',')));
                    const last = parts[0] || '';
                    const first = parts[1] || '';
                    const middle = parts[2] || '';
                    nFallback = this.cleanString([first, middle, last].filter(Boolean).join(' '));
                } else if (key === 'TEL') {
                    const cleaned = this.cleanPhone(value);
                    if (cleaned) {
                        const isMobile = /CELL|MOBILE|WHATSAPP|PREF/i.test(meta);
                        phones.push({ phone: cleaned, priority: isMobile ? 1 : 2 });
                    }
                } else if (key === 'EMAIL' && !email) {
                    email = this.cleanString(value);
                }
            }

            phones.sort((a, b) => a.priority - b.priority);
            const name = fn || nFallback;
            const phone = phones.length > 0 ? phones[0].phone : '';

            if (name || phone) {
                results.push({ name: name || phone, phone, email });
            }
        }

        return results;
    },

    /**
     * parseCSV(text)
     * Parsea archivos CSV exportados de Google Contacts o planillas simples (Nombre, Teléfono, Email).
     */
    parseCSV(text) {
        const rows = [];
        let row = [];
        let field = '';
        let inQuotes = false;

        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (inQuotes) {
                if (ch === '"' && text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else if (ch === '"') {
                    inQuotes = false;
                } else {
                    field += ch;
                }
            } else {
                if (ch === '"') {
                    inQuotes = true;
                } else if (ch === ',' || ch === ';') {
                    row.push(field);
                    field = '';
                } else if (ch === '\n') {
                    row.push(field);
                    rows.push(row);
                    row = [];
                    field = '';
                } else if (ch !== '\r') {
                    field += ch;
                }
            }
        }
        if (field.length > 0 || row.length > 0) {
            row.push(field);
            rows.push(row);
        }

        if (rows.length < 2) return [];

        const headers = rows[0].map((h) => this.cleanString(h).toLowerCase());
        const findCol = (patterns) => headers.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

        const nameCol = findCol(['name', 'nombre completo', 'nombre', 'full name']);
        const firstCol = findCol(['first name', 'given name', 'primer nombre']);
        const lastCol = findCol(['last name', 'family name', 'apellido']);
        const phoneCol = findCol(['phone 1 - value', 'telefono', 'teléfono', 'phone', 'celular', 'whatsapp', 'móvil', 'movil']);
        const emailCol = findCol(['e-mail 1 - value', 'email', 'correo', 'e-mail']);

        const results = [];
        for (let r = 1; r < rows.length; r++) {
            const cols = rows[r];
            if (!cols || cols.every((c) => !c.trim())) continue;

            let name = nameCol !== -1 ? this.cleanString(cols[nameCol]) : '';
            if (!name && (firstCol !== -1 || lastCol !== -1)) {
                name = this.cleanString([
                    firstCol !== -1 ? cols[firstCol] : '',
                    lastCol !== -1 ? cols[lastCol] : ''
                ].filter(Boolean).join(' '));
            }

            let rawPhone = phoneCol !== -1 ? String(cols[phoneCol] || '') : '';
            // Google Contacts CSV separa múltiples teléfonos con " ::: "
            if (rawPhone.includes(':::')) {
                rawPhone = rawPhone.split(':::')[0];
            }
            const phone = this.cleanPhone(rawPhone);
            const email = emailCol !== -1 ? this.cleanString(cols[emailCol]) : '';

            if (name || phone) {
                results.push({ name: name || phone, phone, email });
            }
        }

        return results;
    },

    /**
     * prepareAndRenderPreview(parsedContacts)
     * Cruza los contactos leídos con los pacientes ya cargados, deduplica y renderiza la lista seleccionable.
     */
    async prepareAndRenderPreview(parsedContacts) {
        this._planInfo = await this.getQuotaInfo();
        const seenInBatch = new Set();

        const autoSelectLimit = this._source === 'picker' ? Infinity : 15;
        const shouldAutoCheck = parsedContacts.length <= autoSelectLimit;
        let autoCheckedCount = 0;

        this._candidates = [];

        parsedContacts.forEach((c) => {
            const name = App.sanitize(this.cleanString(c.name));
            const phone = App.sanitize(this.cleanPhone(c.phone));
            const email = App.sanitize(this.cleanString(c.email));
            const key = this.normalizePhoneKey(phone);

            // Evitar duplicados repetidos dentro del mismo archivo/selección
            if (key && seenInBatch.has(key)) return;
            if (key) seenInBatch.add(key);

            const isDuplicate = key ? this._planInfo.existingKeys.has(key) : false;
            const missingPhone = !phone;
            const selectable = !isDuplicate && !missingPhone;

            let selected = false;
            if (selectable && shouldAutoCheck && autoCheckedCount < this._planInfo.remaining) {
                selected = true;
                autoCheckedCount++;
            }

            this._candidates.push({
                id: this._candidates.length,
                name: name || phone || 'Sin nombre',
                phone,
                email,
                isDuplicate,
                missingPhone,
                selectable,
                selected
            });
        });

        this._candidates.sort((a, b) => {
            if (a.selectable !== b.selectable) return a.selectable ? -1 : 1;
            return a.name.localeCompare(b.name);
        });

        this.renderPreviewModal();
    },

    /**
     * renderPreviewModal()
     * Muestra la lista con buscador y checkboxes para elegir qué contactos importar como pacientes.
     */
    renderPreviewModal() {
        const selectableTotal = this._candidates.filter((c) => c.selectable).length;
        const duplicatesTotal = this._candidates.filter((c) => c.isDuplicate).length;
        const noPhoneTotal = this._candidates.filter((c) => c.missingPhone).length;

        document.getElementById('modalTitle').textContent = `Elegir pacientes a importar (${this._candidates.length})`;

        const quotaHint = this._planInfo.maxPatients === -1
            ? 'Tu plan permite pacientes ilimitados.'
            : `Espacios disponibles en tu plan ${this._planInfo.planName}: <strong>${this._planInfo.remaining}</strong>.`;

        const fileHint = this._source === 'file' && this._candidates.length > 15
            ? `<div class="alert alert-info py-2 px-3 small mb-3">
                   <i class="bi bi-funnel me-1"></i>
                   Detectamos muchos contactos en el archivo. Los dejamos <strong>destildados</strong> para que busques y elijas solo a tus pacientes.
               </div>`
            : '';

        document.getElementById('modalBody').innerHTML = `
            ${fileHint}
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                <small class="text-muted">${quotaHint}</small>
                <div class="d-flex gap-2">
                    <button type="button" class="btn btn-outline-primary btn-sm" onclick="Contacts.toggleAllVisible(true)">Tildar visibles</button>
                    <button type="button" class="btn btn-outline-secondary btn-sm" onclick="Contacts.toggleAllVisible(false)">Destildar</button>
                </div>
            </div>

            <div class="input-group mb-3">
                <span class="input-group-text"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="contactPreviewSearch" placeholder="Buscar por nombre o teléfono..." oninput="Contacts.renderPreviewList()">
            </div>

            <div class="d-flex gap-2 flex-wrap mb-2 small">
                <span class="badge bg-success bg-opacity-10 text-success">${selectableTotal} listos para importar</span>
                ${duplicatesTotal > 0 ? `<span class="badge bg-secondary bg-opacity-10 text-secondary">${duplicatesTotal} ya agendados</span>` : ''}
                ${noPhoneTotal > 0 ? `<span class="badge bg-warning bg-opacity-10 text-warning">${noPhoneTotal} sin teléfono</span>` : ''}
            </div>

            <div id="contactPreviewList" class="list-group" style="max-height: 320px; overflow-y: auto;"></div>
        `;

        document.getElementById('modalFooter').innerHTML = `
            <button type="button" class="btn btn-outline-secondary" onclick="Contacts.showModal()">
                <i class="bi bi-arrow-left me-1"></i>Volver
            </button>
            <button type="button" class="btn btn-primary" id="btnConfirmImportContacts" onclick="Contacts.importSelected()">
                <i class="bi bi-check2-circle me-1"></i>Importar seleccionados
            </button>
        `;

        this.renderPreviewList();
    },

    /**
     * renderPreviewList()
     * Renderiza las filas filtradas del listado de contactos candidatos.
     */
    renderPreviewList() {
        const listEl = document.getElementById('contactPreviewList');
        if (!listEl) return;

        const searchEl = document.getElementById('contactPreviewSearch');
        const q = searchEl ? searchEl.value.toLowerCase().trim() : '';

        const filtered = q
            ? this._candidates.filter((c) =>
                c.name.toLowerCase().includes(q) ||
                (c.phone && c.phone.toLowerCase().includes(q)) ||
                (c.email && c.email.toLowerCase().includes(q))
            )
            : this._candidates;

        if (filtered.length === 0) {
            listEl.innerHTML = `<div class="list-group-item text-center text-muted py-4">No hay contactos que coincidan con "${App.escapeHtml(q)}"</div>`;
            this.updateImportButton();
            return;
        }

        // Mostrar hasta 150 filas a la vez para mantener la UI instantánea en móviles
        const slice = filtered.slice(0, 150);

        let html = slice.map((c) => {
            const disabledAttr = !c.selectable ? 'disabled' : '';
            const checkedAttr = c.selected ? 'checked' : '';
            const statusBadge = c.isDuplicate
                ? '<span class="badge bg-secondary">Ya existe</span>'
                : (c.missingPhone ? '<span class="badge bg-warning text-dark">Sin teléfono</span>' : '');

            return `
                <label class="list-group-item list-group-item-action d-flex align-items-center gap-3 ${!c.selectable ? 'opacity-75' : ''}" style="cursor:${c.selectable ? 'pointer' : 'default'};">
                    <input class="form-check-input mt-0 flex-shrink-0" type="checkbox" ${checkedAttr} ${disabledAttr}
                           onchange="Contacts.toggleCandidate(${c.id}, this.checked)">
                    <div class="flex-grow-1 min-width-0">
                        <div class="fw-semibold text-truncate">${App.escapeHtml(c.name)}</div>
                        <small class="text-muted d-block text-truncate">
                            <i class="bi bi-telephone me-1"></i>${c.phone ? App.escapeHtml(c.phone) : 'Sin número'}
                            ${c.email ? ` · <i class="bi bi-envelope me-1"></i>${App.escapeHtml(c.email)}` : ''}
                        </small>
                    </div>
                    ${statusBadge}
                </label>`;
        }).join('');

        if (filtered.length > 150) {
            html += `<div class="list-group-item text-center small text-muted py-2">Mostrando los primeros 150 de ${filtered.length}. Usá el buscador para encontrar más contactos.</div>`;
        }

        listEl.innerHTML = html;
        this.updateImportButton();
    },

    toggleCandidate(id, isChecked) {
        const item = this._candidates.find((c) => c.id === id);
        if (!item || !item.selectable) return;

        if (isChecked) {
            const selectedCount = this._candidates.filter((c) => c.selected).length;
            if (selectedCount >= this._planInfo.remaining) {
                App.showToast(`Alcanzaste el límite de tu plan (${this._planInfo.maxPatients} pacientes).`, 'warning');
                this.renderPreviewList();
                return;
            }
        }

        item.selected = isChecked;
        this.updateImportButton();
    },

    toggleAllVisible(checked) {
        const searchEl = document.getElementById('contactPreviewSearch');
        const q = searchEl ? searchEl.value.toLowerCase().trim() : '';

        let selectedCount = this._candidates.filter((c) => c.selected).length;
        let hitLimit = false;

        this._candidates.forEach((c) => {
            if (!c.selectable) return;
            const matches = !q ||
                c.name.toLowerCase().includes(q) ||
                (c.phone && c.phone.toLowerCase().includes(q)) ||
                (c.email && c.email.toLowerCase().includes(q));
            if (!matches) return;

            if (checked) {
                if (!c.selected) {
                    if (selectedCount < this._planInfo.remaining) {
                        c.selected = true;
                        selectedCount++;
                    } else {
                        hitLimit = true;
                    }
                }
            } else if (c.selected) {
                c.selected = false;
                selectedCount--;
            }
        });

        if (hitLimit) {
            App.showToast(`Se tildaron hasta el límite disponible de tu plan (${this._planInfo.remaining}).`, 'info');
        }

        this.renderPreviewList();
    },

    updateImportButton() {
        const btn = document.getElementById('btnConfirmImportContacts');
        if (!btn) return;
        const count = this._candidates.filter((c) => c.selected).length;
        btn.disabled = count === 0;
        btn.innerHTML = count > 0
            ? `<i class="bi bi-check2-circle me-1"></i>Importar ${count} paciente${count === 1 ? '' : 's'}`
            : `<i class="bi bi-check2-circle me-1"></i>Seleccioná al menos 1`;
    },

    /**
     * importSelected()
     * Guarda en Firestore (o Demo) los contactos tildados por el profesional.
     */
    async importSelected() {
        const toImport = this._candidates.filter((c) => c.selected && c.selectable);
        if (toImport.length === 0) return;

        const btn = document.getElementById('btnConfirmImportContacts');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>Importando (0/${toImport.length})...`;
        }

        const isDemo = typeof Demo !== 'undefined' && Demo.isActive();
        const uid = Auth.getUid();
        if (!isDemo && !uid) {
            App.showToast('Iniciá sesión para importar contactos', 'warning');
            if (btn) btn.disabled = false;
            return;
        }
        const { addDoc, collection } = window.firebaseExports || {};
        const db = window.firebaseDB;

        let imported = 0;
        let failed = 0;

        for (const c of toImport) {
            const patientData = {
                name: c.name,
                phone: c.phone,
                email: c.email || '',
                insurance: '',
                status: 'active',
                reason: '',
                cardiac: '',
                cardiacDetail: '',
                diseases: '',
                allergies: '',
                medication: '',
                observations: '',
                importedFrom: this._source === 'picker' ? 'phone_contacts' : 'vcard_file',
                createdAt: new Date().toISOString()
            };

            try {
                if (isDemo) {
                    Demo.savePatient(null, patientData);
                } else {
                    await addDoc(collection(db, 'users', uid, 'patients'), patientData);
                }
                imported++;
                if (btn) {
                    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>Importando (${imported}/${toImport.length})...`;
                }
            } catch (err) {
                console.error('[Contacts] Error guardando paciente importado:', err);
                failed++;
            }
        }

        if (!isDemo && uid && typeof Cache !== 'undefined') {
            Cache.invalidate(`patients_${uid}`);
        }

        const modalEl = document.getElementById('appModal');
        const modalInst = bootstrap.Modal.getInstance(modalEl);
        if (modalInst) modalInst.hide();

        if (imported > 0) {
            App.showToast(
                `${imported} paciente${imported === 1 ? '' : 's'} importado${imported === 1 ? '' : 's'} correctamente${isDemo ? ' (Demo)' : ''}`,
                'success'
            );
            if (typeof Patients !== 'undefined') {
                Patients.render();
            }
        } else if (failed > 0) {
            App.showToast('No se pudieron importar los contactos. Revisá tu conexión e intentá de nuevo.', 'danger');
        }
    },

    /**
     * buildVCardEntry(patient)
     * Genera un bloque vCard 3.0 UTF-8 para guardar un paciente en la agenda del celular.
     */
    buildVCardEntry(patient) {
        const escapeVcf = (val) => String(val || '')
            .replace(/\\/g, '\\\\')
            .replace(/\n/g, '\\n')
            .replace(/;/g, '\\;')
            .replace(/,/g, '\\,');

        const name = this.cleanString(patient.name || 'Paciente');
        const phone = this.cleanPhone(patient.phone || '');
        const email = this.cleanString(patient.email || '');
        const lines = [
            'BEGIN:VCARD',
            'VERSION:3.0',
            `FN;CHARSET=UTF-8:${escapeVcf(name)}`,
            `N;CHARSET=UTF-8:;${escapeVcf(name)};;;`
        ];
        if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
        if (email) lines.push(`EMAIL;TYPE=INTERNET:${escapeVcf(email)}`);
        lines.push('NOTE;CHARSET=UTF-8:Paciente registrado en MisTurnos');
        lines.push('END:VCARD');
        return lines.join('\r\n');
    },

    /**
     * triggerVCardDownload(content, filename)
     */
    triggerVCardDownload(content, filename) {
        const blob = new Blob([content], { type: 'text/vcard;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    /**
     * exportPatientVCard(patientId)
     * Descarga un archivo .vcf para agendar a un paciente puntual en el teléfono / WhatsApp.
     */
    async exportPatientVCard(patientId) {
        const patient = await Patients.getById(patientId);
        if (!patient) {
            App.showToast('Paciente no encontrado', 'warning');
            return;
        }

        const vcf = this.buildVCardEntry(patient);
        const safeName = (patient.name || 'paciente').toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'paciente';
        this.triggerVCardDownload(vcf, `${safeName}.vcf`);
        App.showToast('Contacto descargado (.vcf). Abrilo en tu celular para agendarlo.', 'success');
    },

    /**
     * exportAllPatientsVCard()
     * Descarga todos los pacientes activos en un único archivo .vcf.
     */
    async exportAllPatientsVCard() {
        const patients = await Patients.getAll();
        const withPhone = patients.filter((p) => p.name || p.phone);

        if (withPhone.length === 0) {
            App.showToast('Todavía no tenés pacientes cargados para exportar.', 'info');
            return;
        }

        const vcf = withPhone.map((p) => this.buildVCardEntry(p)).join('\r\n');
        const dateStr = App.formatDate(new Date());
        this.triggerVCardDownload(vcf, `misturnos-pacientes-${dateStr}.vcf`);
        App.showToast(`${withPhone.length} contacto(s) exportado(s). Abrí el archivo en tu celular para agendarlos.`, 'success');
    }
};
