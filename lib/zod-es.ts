import { z } from "zod";

/**
 * Mensajes de validación en español claro para todo el portal (servidor y navegador).
 * Los mensajes propios de cada esquema (`.min(2, "Escribe el nombre")`) tienen prioridad;
 * esto solo cubre los que no tienen uno, para que nunca se vea inglés ni jerga técnica.
 */
z.config(z.locales.es());
z.config({
  customError: (iss) => {
    const empty = iss.input === undefined || iss.input === null || iss.input === "";
    switch (iss.code) {
      case "invalid_type":
        return empty ? "Este dato es obligatorio." : "El valor no es válido.";
      case "too_small":
        if (iss.origin === "string") return Number(iss.minimum) <= 1 ? "Este dato es obligatorio." : `Escribe al menos ${iss.minimum} caracteres.`;
        if (iss.origin === "array" || iss.origin === "set") return Number(iss.minimum) <= 1 ? "Agrega al menos uno." : `Agrega al menos ${iss.minimum}.`;
        return `El valor debe ser ${iss.inclusive ? "al menos" : "mayor que"} ${iss.minimum}.`;
      case "too_big":
        if (iss.origin === "string") return `Escribe máximo ${iss.maximum} caracteres.`;
        if (iss.origin === "array" || iss.origin === "set") return `Máximo ${iss.maximum} elementos.`;
        return `El valor debe ser ${iss.inclusive ? "como máximo" : "menor que"} ${iss.maximum}.`;
      case "invalid_value":
      case "invalid_union":
        return "Elige una opción válida.";
      case "invalid_format":
        return "El formato no es válido.";
      case "not_multiple_of":
        return "El valor no es válido.";
      case "unrecognized_keys":
      case "invalid_key":
      case "invalid_element":
        return "Los datos enviados no son válidos. Recarga la página e intenta de nuevo.";
      default:
        return undefined; // cae al idioma español de zod
    }
  },
});

export { z };
