// @ts-nocheck
/*
 * MisTurnos - © 2026 Sebastián Russo
 * Todos los derechos reservados.
 *
 * PROFILE.JS - Firestore
 */

const Profile = {

    async load() {
        const uid = Auth.getUid();
        if (!uid) return;

        const { doc, getDoc } = window.firebaseExports;
        const db = window.firebaseDB;

        try {
            let profile = {};
            if (typeof Demo !== 'undefined' && Demo.isActive()) {
                profile = Demo.getProfile() || {};
            } else {
                const docSnap = await getDoc(doc(db, 'users', uid));
                profile = docSnap.exists() ? docSnap.data() : {};
            }

            const user = Auth.getCurrentUser();
            if (!user) return;

            document.getElementById('profileName').value = profile.name || user.name || '';
            document.getElementById('profileSpecialty').value = profile.specialty || user.specialty || '';
            document.getElementById('profileEmail').value = profile.email || user.email || '';
            document.getElementById('profilePhone').value = profile.phone || '';
            document.getElementById('profileAddress').value = profile.address || '';
            document.getElementById('profileMapUrl').value = profile.mapUrl || '';
            document.getElementById('profileInstagram').value = profile.instagram || '';
            document.getElementById('profileFacebook').value = profile.facebook || '';
            document.getElementById('profileLinkedIn').value = profile.linkedin || '';
            document.getElementById('profileNeedsMedical').checked = profile.needsMedicalData || false;

            // Preferencias de la práctica
            document.getElementById('profileAppointmentTerm').value = profile.appointmentTerm || 'turno';
            document.getElementById('profileMessageTone').value = profile.messageTone || 'formal';
            const allowsOnline = profile.allowsOnline || false;
            document.getElementById('profileAllowsOnline').checked = allowsOnline;
            document.getElementById('profileOnlineLink').value = profile.onlineLink || '';
            this.toggleOnlineLinkField(allowsOnline);

            // Duración y horarios de atención
            const defaultDuration = parseInt(profile.defaultDuration, 10) || 30;
            const durationSelect = document.getElementById('profileDefaultDuration');
            const customDurationInput = document.getElementById('profileCustomDuration');
            const presetValues = ['15', '20', '30', '40', '45', '50', '60', '90', '120'];
            if (durationSelect) {
                if (presetValues.includes(String(defaultDuration))) {
                    durationSelect.value = String(defaultDuration);
                    this.toggleCustomDuration(false);
                } else {
                    durationSelect.value = 'custom';
                    if (customDurationInput) customDurationInput.value = defaultDuration;
                    this.toggleCustomDuration(true);
                }
            }
            const workStartEl = document.getElementById('profileWorkStart');
            const workEndEl = document.getElementById('profileWorkEnd');
            if (workStartEl) workStartEl.value = profile.workStart || '08:00';
            if (workEndEl) workEndEl.value = profile.workEnd || '20:00';
            const workDays = Array.isArray(profile.workDays) ? profile.workDays.map(Number) : [1, 2, 3, 4, 5];
            document.querySelectorAll('input[name="profileWorkDay"]').forEach((cb) => {
                cb.checked = workDays.includes(Number(cb.value));
            });

            const photoPreview = document.getElementById('profilePhotoPreview');
            if (profile.photo) {
                photoPreview.src = profile.photo;
            }

            document.getElementById('profileNameDisplay').textContent = profile.name || user.name;
            document.getElementById('profileSpecialtyDisplay').textContent = profile.specialty || user.specialty;

            const planBadge = document.getElementById('profilePlanDisplay');
            if (planBadge) {
                const currentPlan = await Billing.getCurrentPlan(uid);
                const planDetails = Billing.plans[currentPlan.planId];
                if (planDetails) {
                    planBadge.textContent = planDetails.name;
                    const colors = { basic: 'secondary', professional: 'primary', clinic: 'success' };
                    planBadge.className = `badge bg-${colors[currentPlan.planId] || 'secondary'} ms-2`;
                }
            }

            this.updateMapPreview(profile.mapUrl || '');
        } catch (err) {
            console.error('[Profile] Error loading:', err);
        }
    },

    async save(event) {
        event.preventDefault();

        const { doc, setDoc, getDoc } = window.firebaseExports;
                const db = window.firebaseDB;
                const uid = Auth.getUid();

        const workStart = document.getElementById('profileWorkStart')?.value || '08:00';
        const workEnd = document.getElementById('profileWorkEnd')?.value || '20:00';
        if (workEnd <= workStart) {
            App.showToast('La hora de cierre debe ser posterior a la hora de inicio', 'warning');
            return;
        }

        const profile = {
            name: App.sanitize(document.getElementById('profileName').value.trim()),
            specialty: App.sanitize(document.getElementById('profileSpecialty').value.trim()),
            email: document.getElementById('profileEmail').value.trim(),
            phone: App.sanitize(document.getElementById('profilePhone').value.trim()),
            address: App.sanitize(document.getElementById('profileAddress').value.trim()),
            mapUrl: document.getElementById('profileMapUrl').value.trim(),
            instagram: App.sanitize(document.getElementById('profileInstagram').value.trim()),
            facebook: App.sanitize(document.getElementById('profileFacebook').value.trim()),
            linkedin: App.sanitize(document.getElementById('profileLinkedIn').value.trim()),
            needsMedicalData: document.getElementById('profileNeedsMedical').checked,
            appointmentTerm: document.getElementById('profileAppointmentTerm').value || 'turno',
            messageTone: document.getElementById('profileMessageTone').value || 'formal',
            allowsOnline: document.getElementById('profileAllowsOnline').checked,
            onlineLink: document.getElementById('profileOnlineLink').value.trim(),
            defaultDuration: this.getSelectedDurationMinutes(),
            workStart: workStart,
            workEnd: workEnd,
            workDays: this.getSelectedWorkDays()
        };

        try {
            if (typeof Demo !== 'undefined' && Demo.isActive()) {
                const updated = Demo.updateProfile(profile);
                if (Auth.getCurrentUser() && updated) {
                    Object.assign(Auth.getCurrentUser(), updated);
                }
                document.getElementById('navUserName').textContent = profile.name;
                document.getElementById('profileNameDisplay').textContent = profile.name;
                document.getElementById('profileSpecialtyDisplay').textContent = profile.specialty;
                this.updateMapPreview(profile.mapUrl);
                App.showToast('Perfil actualizado en Modo Demo', 'success');
                return;
            }

            const userRef = doc(db, 'users', uid);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists() && userSnap.data().photo) {
                profile.photo = userSnap.data().photo;
            }

            await setDoc(userRef, profile, { merge: true });

            // Sincronizar usuario activo en sesión
            const currentUser = Auth.getCurrentUser();
            if (currentUser) {
                Object.assign(currentUser, profile);
            }

            document.getElementById('navUserName').textContent = profile.name;
            document.getElementById('profileNameDisplay').textContent = profile.name;
            document.getElementById('profileSpecialtyDisplay').textContent = profile.specialty;

            this.updateMapPreview(profile.mapUrl);

            App.showToast('Perfil guardado correctamente', 'success');
        } catch (err) {
            console.error('[Profile] Error saving:', err);
            App.showToast('Error al guardar el perfil', 'danger');
        }
    },

    toggleCustomDuration(forcedState) {
        const select = document.getElementById('profileDefaultDuration');
        const container = document.getElementById('profileCustomDurationContainer');
        if (!container) return;
        const isCustom = typeof forcedState === 'boolean' ? forcedState : (select && select.value === 'custom');
        container.classList.toggle('d-none', !isCustom);
    },

    getSelectedDurationMinutes() {
        const select = document.getElementById('profileDefaultDuration');
        if (!select) return 30;
        let val = select.value === 'custom'
            ? parseInt(document.getElementById('profileCustomDuration')?.value, 10)
            : parseInt(select.value, 10);
        if (isNaN(val) || val < 5) val = 30;
        if (val > 480) val = 480;
        return val;
    },

    getSelectedWorkDays() {
        const selected = [];
        document.querySelectorAll('input[name="profileWorkDay"]:checked').forEach((cb) => {
            selected.push(Number(cb.value));
        });
        return selected.length > 0 ? selected : [1, 2, 3, 4, 5];
    },

    toggleOnlineLinkField(forcedState) {
        const isChecked = typeof forcedState === 'boolean'
            ? forcedState
            : (document.getElementById('profileAllowsOnline') && document.getElementById('profileAllowsOnline').checked);
        const container = document.getElementById('profileOnlineLinkContainer');
        if (container) {
            if (isChecked) {
                container.classList.remove('d-none');
            } else {
                container.classList.add('d-none');
            }
        }
    },

    handlePhoto(event) {
        const file = event.target.files[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            App.showToast('El archivo debe ser una imagen', 'warning');
            return;
        }

        if (file.size > 500 * 1024) {
            App.showToast('La imagen no debe superar los 500KB', 'warning');
            return;
        }

        const reader = new FileReader();

        reader.onload = (e) => {
            const base64 = e.target.result;

            this.resizeImage(base64, 200, 200).then(async (resized) => {
        const { doc, setDoc, getDoc } = window.firebaseExports;
                const db = window.firebaseDB;
                const uid = Auth.getUid();

                try {
                    if (typeof Demo !== 'undefined' && Demo.isActive()) {
                        Demo.updateProfile({ photo: resized });
                        document.getElementById('profilePhotoPreview').src = resized;
                        App.showToast('Foto actualizada en Modo Demo', 'success');
                        return;
                    }

                    await setDoc(doc(db, 'users', uid), {
                        photo: resized
                    }, { merge: true });

                    document.getElementById('profilePhotoPreview').src = resized;
                    App.showToast('Foto de perfil actualizada', 'success');
                } catch (err) {
                    console.error('[Profile] Error saving photo:', err);
                    App.showToast('Error al guardar la foto', 'danger');
                }
            });
        };

        reader.readAsDataURL(file);
    },

    resizeImage(base64, maxWidth, maxHeight) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                let width = img.width;
                let height = img.height;

                if (width > maxWidth) {
                    height = (height * maxWidth) / width;
                    width = maxWidth;
                }
                if (height > maxHeight) {
                    width = (width * maxHeight) / height;
                    height = maxHeight;
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                resolve(canvas.toDataURL('image/jpeg', 0.8));
            };
            img.src = base64;
        });
    },

    updateMapPreview(mapUrl) {
        const container = document.getElementById('profileMapContainer');
        const iframe = document.getElementById('profileMapFrame');

        if (!mapUrl) {
            container.classList.add('d-none');
            return;
        }

        let embedUrl = mapUrl;

        if (mapUrl.includes('@')) {
            const match = mapUrl.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
            if (match) {
                embedUrl = `https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3000!2d${match[2]}!3d${match[1]}!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1`;
            }
        }

        iframe.src = embedUrl;
        container.classList.remove('d-none');
    }
};
