// Formulario por pasos del sitio. Envía a /api/leads (mismo dominio, contrato leads v1).
// Muestra "recibido" solo con 200 o 201. Cualquier otra respuesta es un error y conserva los datos.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIMEOUT_MS = 10000;

type Datos = {
  interes: string;
  servicio: string;
  nombre: string;
  telefono: string;
  forma: string;
  correo: string;
  ciudad: string;
  mensaje: string;
  consentimiento: boolean;
  captcha: string;
  honeypot: string;
};

const MENSAJES: Record<string, string> = {
  requerido: "Este dato es obligatorio.",
  formato: "Revisa el formato de este dato.",
  longitud: "Este dato es demasiado largo o corto.",
  valor_invalido: "Elige una opción válida.",
  consentimiento: "Necesitamos tu consentimiento para responder tu solicitud.",
};

const PASO_DE_CAMPO: Record<string, string> = {
  interes: "interes",
  nombre: "nombre",
  telefono: "telefono",
  forma_contacto: "forma",
  correo: "correo",
  ciudad: "ciudad",
  mensaje: "mensaje",
  consentimiento: "consentimiento",
};

function leer(form: HTMLFormElement): Datos {
  const fd = new FormData(form);
  const t = (k: string) => String(fd.get(k) ?? "").trim();
  const marcado = form.querySelector<HTMLInputElement>('input[name="servicio"]:checked');
  const categoria = marcado?.closest<HTMLElement>("[data-categoria]");
  return {
    interes: categoria?.dataset.categoria ?? "",
    servicio: t("servicio"),
    nombre: t("nombre"),
    telefono: t("telefono"),
    forma: t("forma_contacto"),
    correo: t("correo"),
    ciudad: t("ciudad"),
    mensaje: t("mensaje"),
    consentimiento: fd.get("consentimiento") === "on",
    captcha: t("captcha"),
    honeypot: t("sitio_web"),
  };
}

// Solo letras (con acentos), espacios, apóstrofes, puntos y guiones. Sin números: filtra bots simples.
const SOLO_TEXTO = /^[\p{L}][\p{L}\s'.-]*$/u;
const LETRAS = /\p{L}/u;

function esTexto(valor: string): boolean {
  return SOLO_TEXTO.test(valor) && [...valor].filter((c) => LETRAS.test(c)).length >= 2;
}

let capturaRespuesta = 0;

function nuevaPregunta(): { texto: string; respuesta: number } {
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 1 + Math.floor(Math.random() * 9);
  return { texto: `¿Cuánto es ${a} + ${b}?`, respuesta: a + b };
}

function secuencia(d: Datos): string[] {
  const pasos = ["nombre", "ciudad", "interes", "mensaje", "telefono", "forma"];
  if (d.forma === "correo") pasos.push("correo");
  pasos.push("consentimiento");
  return pasos;
}

function errorDe(paso: string, d: Datos): string | null {
  switch (paso) {
    case "interes":
      return d.servicio ? null : "Elige un servicio para continuar.";
    case "nombre":
      if (!d.nombre) return "Escribe tu nombre para poder atenderte.";
      return d.nombre.length > 120 || !esTexto(d.nombre)
        ? "Escribe tu nombre con letras, sin números ni símbolos."
        : null;
    case "telefono":
      return d.telefono.replace(/\D/g, "").length === 8
        ? null
        : "Escribe los 8 dígitos de tu teléfono.";
    case "forma":
      return d.forma ? null : "Elige cómo prefieres que te contactemos.";
    case "correo":
      return EMAIL.test(d.correo) && d.correo.length <= 254
        ? null
        : "Escribe un correo válido.";
    case "ciudad":
      if (!d.ciudad) return null;
      if (d.ciudad.length > 80) return "La ciudad puede tener hasta 80 caracteres.";
      return esTexto(d.ciudad) ? null : "Escribe la ciudad con letras, sin números ni símbolos.";
    case "mensaje":
      return d.mensaje.length <= 1000 ? null : "El mensaje puede tener hasta 1000 caracteres.";
    case "consentimiento":
      if (!d.consentimiento) return MENSAJES.consentimiento;
      return d.captcha === String(capturaRespuesta) ? null : "La respuesta de verificación no es correcta.";
    default:
      return null;
  }
}

function nuevoEnvioId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function initFormulario(): void {
  const root = document.querySelector<HTMLElement>("[data-formulario]");
  const form = root?.querySelector<HTMLFormElement>("form");
  if (!root || !form) return;
  const formEl: HTMLFormElement = form;

  const versionAviso = root.dataset.versionAviso ?? "";
  const pasos = Array.from(formEl.querySelectorAll<HTMLFieldSetElement>("[data-paso]"));
  const progreso = root.querySelector<HTMLElement>("[data-progreso]");
  const pasoActual = root.querySelector<HTMLElement>("[data-paso-actual]");
  const pasoTotal = root.querySelector<HTMLElement>("[data-paso-total]");
  const errorEl = root.querySelector<HTMLElement>("[data-error]");
  const btnAtras = root.querySelector<HTMLButtonElement>("[data-atras]");
  const btnSiguiente = root.querySelector<HTMLButtonElement>("[data-siguiente]");
  const btnEnviar = root.querySelector<HTMLButtonElement>("[data-enviar]");
  const exito = root.querySelector<HTMLElement>("[data-exito]");
  const contadorMensaje = root.querySelector<HTMLElement>("[data-contador-mensaje]");
  const envioId = nuevoEnvioId();
  const pregunta = nuevaPregunta();
  capturaRespuesta = pregunta.respuesta;
  const textoPregunta = root.querySelector<HTMLElement>("[data-captcha-pregunta]");
  if (textoPregunta) textoPregunta.textContent = pregunta.texto;
  let indice = 0;

  const paso = (nombre: string) => pasos.find((p) => p.dataset.paso === nombre);
  const campoDe = (nombre: string) =>
    paso(nombre)?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea") ?? null;
  const actual = () => secuencia(leer(formEl))[indice];

  function marcarError(texto: string, nombre?: string) {
    if (!errorEl) return;
    errorEl.textContent = texto;
    errorEl.hidden = false;
    if (nombre) {
      const campo = campoDe(nombre);
      campo?.setAttribute("aria-invalid", "true");
      campo?.focus();
    }
  }

  function limpiarError() {
    if (!errorEl) return;
    errorEl.textContent = "";
    errorEl.hidden = true;
    formEl.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute("aria-invalid"));
  }

  function etiquetaSiguiente(paso: string, d: Datos): string {
    const opcional = paso === "ciudad" && !d.ciudad;
    return opcional ? "Omitir" : "Continuar";
  }

  function personalizar(nombre: string) {
    const pregunta = formEl.querySelector<HTMLElement>("[data-pregunta-ciudad]");
    if (pregunta) {
      pregunta.textContent = nombre
        ? `Mucho gusto, ${nombre}. ¿En qué ciudad nos escribes?`
        : "¿En qué ciudad nos escribes?";
    }
  }

  function mostrar(enfocar: boolean) {
    const seq = secuencia(leer(formEl));
    personalizar(leer(formEl).nombre.split(" ")[0] ?? "");
    if (indice > seq.length - 1) indice = seq.length - 1;
    const nombre = seq[indice];
    pasos.forEach((p) => {
      p.hidden = p.dataset.paso !== nombre;
    });
    if (progreso) progreso.style.width = `${((indice + 1) / seq.length) * 100}%`;
    if (pasoActual) pasoActual.textContent = String(indice + 1);
    if (pasoTotal) pasoTotal.textContent = String(seq.length);
    if (btnAtras) btnAtras.hidden = indice === 0;
    if (btnSiguiente) {
      btnSiguiente.hidden = nombre === "consentimiento";
      btnSiguiente.textContent = etiquetaSiguiente(nombre, leer(formEl));
    }
    if (btnEnviar) btnEnviar.hidden = nombre !== "consentimiento";
    if (enfocar) paso(nombre)?.querySelector<HTMLElement>("legend")?.focus();
  }

  function siguiente() {
    const d = leer(formEl);
    const seq = secuencia(d);
    const nombre = seq[indice];
    const e = errorDe(nombre, d);
    if (e) return marcarError(e, nombre);
    limpiarError();
    if (indice < seq.length - 1) {
      indice += 1;
      mostrar(true);
    }
  }

  function atras() {
    limpiarError();
    if (indice > 0) {
      indice -= 1;
      mostrar(true);
    }
  }

  function construirCuerpo(d: Datos) {
    const cuerpo: Record<string, unknown> = {
      version: 1,
      envio_id: envioId,
      nombre: d.nombre,
      telefono: `+504${d.telefono.replace(/\D/g, "")}`,
      forma_contacto: d.forma,
      interes: d.interes,
      servicio: d.servicio,
      consentimiento: { aceptado: true, version_aviso: versionAviso },
      origen: { formulario: "contacto", pagina: location.pathname },
      sitio_web: d.honeypot,
    };
    if (d.correo) cuerpo.correo = d.correo;
    if (d.ciudad) cuerpo.ciudad = d.ciudad;
    if (d.mensaje) cuerpo.mensaje = d.mensaje;
    return cuerpo;
  }

  async function enviar(d: Datos) {
    if (btnEnviar) btnEnviar.disabled = true;
    formEl.setAttribute("aria-busy", "true");
    limpiarError();
    const controlador = new AbortController();
    const espera = window.setTimeout(() => controlador.abort(), TIMEOUT_MS);
    try {
      const respuesta = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(construirCuerpo(d)),
        signal: controlador.signal,
      });
      if (respuesta.status === 200 || respuesta.status === 201) {
        formEl.hidden = true;
        if (exito) {
          exito.hidden = false;
          exito.focus();
        }
        return;
      }
      if (respuesta.status === 422) {
        const cuerpo = (await respuesta.json().catch(() => null)) as
          | { errores?: { campo: string; codigo: string }[] }
          | null;
        const primero = cuerpo?.errores?.[0];
        const nombre = primero ? PASO_DE_CAMPO[primero.campo] : undefined;
        if (nombre) {
          indice = Math.max(0, secuencia(d).indexOf(nombre));
          mostrar(true);
          return marcarError(MENSAJES[primero!.codigo] ?? "Revisa este dato.", nombre);
        }
      }
      if (respuesta.status === 429) {
        return marcarError("Recibimos muchas solicitudes desde tu conexión. Intenta en unos minutos.");
      }
      marcarError(
        "No pudimos enviar tu solicitud. Tus datos siguen aquí: intenta de nuevo o escríbenos por WhatsApp.",
      );
    } catch {
      marcarError(
        "No pudimos enviar tu solicitud. Tus datos siguen aquí: intenta de nuevo o escríbenos por WhatsApp.",
      );
    } finally {
      window.clearTimeout(espera);
      formEl.removeAttribute("aria-busy");
      if (btnEnviar) btnEnviar.disabled = false;
    }
  }

  btnSiguiente?.addEventListener("click", siguiente);
  formEl.addEventListener("input", () => {
    if (btnSiguiente && !btnSiguiente.hidden) {
      btnSiguiente.textContent = etiquetaSiguiente(actual(), leer(formEl));
    }
  });
  btnAtras?.addEventListener("click", atras);

  formEl.addEventListener("change", (ev) => {
    const destino = ev.target as HTMLInputElement;
    if (destino.type === "radio" && destino.checked) {
      window.setTimeout(() => {
        if (actual() !== "consentimiento") siguiente();
      }, 250);
    }
  });

  formEl.addEventListener("keydown", (ev) => {
    const destino = ev.target as HTMLInputElement;
    if (ev.key === "Enter" && destino.tagName === "INPUT" && !["radio", "checkbox"].includes(destino.type)) {
      ev.preventDefault();
      siguiente();
    }
  });

  formEl.querySelector<HTMLInputElement>('input[name="telefono"]')?.addEventListener("input", (ev) => {
    const campo = ev.target as HTMLInputElement;
    const digitos = campo.value.replace(/\D/g, "").slice(0, 8);
    campo.value = digitos.length > 4 ? `${digitos.slice(0, 4)}-${digitos.slice(4)}` : digitos;
  });

  formEl.querySelector<HTMLTextAreaElement>('textarea[name="mensaje"]')?.addEventListener("input", (ev) => {
    const largo = (ev.target as HTMLTextAreaElement).value.length;
    if (contadorMensaje) contadorMensaje.textContent = `${largo} / 1000`;
  });

  formEl.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = leer(formEl);
    const seq = secuencia(d);
    for (let i = 0; i < seq.length; i++) {
      const e = errorDe(seq[i], d);
      if (e) {
        indice = i;
        mostrar(true);
        return marcarError(e, seq[i]);
      }
    }
    void enviar(d);
  });

  mostrar(false);
}
