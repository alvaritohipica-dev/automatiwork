/**
 * Validación de documentos españoles (DNI, NIE, CIF). Lógica pura.
 * La base de datos repite la comprobación de DNI/NIE (app.is_valid_spanish_id).
 */

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

/** Quita espacios y guiones y pasa a mayúsculas: " 12.345.678-z " -> "12345678Z". */
export function normalizeIdNumber(value: string): string {
  return value.toUpperCase().replace(/[\s.\-]/g, "");
}

export function isValidDni(value: string): boolean {
  const v = normalizeIdNumber(value);
  if (!/^\d{8}[A-Z]$/.test(v)) return false;
  return DNI_LETTERS[Number(v.slice(0, 8)) % 23] === v[8];
}

export function isValidNie(value: string): boolean {
  const v = normalizeIdNumber(value);
  if (!/^[XYZ]\d{7}[A-Z]$/.test(v)) return false;
  const digits = String("XYZ".indexOf(v[0])) + v.slice(1, 8);
  return DNI_LETTERS[Number(digits) % 23] === v[8];
}

export function isValidPassport(value: string): boolean {
  return /^[A-Z0-9]{5,20}$/.test(normalizeIdNumber(value));
}

export function isValidCif(value: string): boolean {
  const v = normalizeIdNumber(value);
  const match = /^([ABCDEFGHJNPQRSUVW])(\d{7})([0-9A-J])$/.exec(v);
  if (!match) return false;
  const [, letter, digits, control] = match;

  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const n = Number(digits[i]);
    if (i % 2 === 0) {
      const doubled = n * 2;
      sum += Math.floor(doubled / 10) + (doubled % 10);
    } else {
      sum += n;
    }
  }
  const controlDigit = (10 - (sum % 10)) % 10;
  const controlLetter = "JABCDEFGHI"[controlDigit];

  if ("PQRSNW".includes(letter)) return control === controlLetter;
  if ("ABEH".includes(letter)) return control === String(controlDigit);
  return control === String(controlDigit) || control === controlLetter;
}

/** NIF de empresa o autónomo: CIF, DNI o NIE. */
export function isValidTaxId(value: string): boolean {
  return isValidCif(value) || isValidDni(value) || isValidNie(value);
}

export type PersonalDocumentType = "dni" | "nie" | "pasaporte";

export function isValidPersonalDocument(type: PersonalDocumentType, value: string): boolean {
  if (type === "dni") return isValidDni(value);
  if (type === "nie") return isValidNie(value);
  return isValidPassport(value);
}
