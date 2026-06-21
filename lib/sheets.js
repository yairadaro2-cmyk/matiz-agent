import { google } from 'googleapis';

// ─────────────────────────────────────────────
// GOOGLE SHEETS — Reservas Matiz
// ─────────────────────────────────────────────
// Sheet: "Respuestas de formulario 1"
// Columnas: Marca temporal | Puntuación | Nombre y Apellido | Teléfono |
//           Cantidad de personas | Día de la reserva | Horario | Comentarios | Seña?
//
// Sheet "DATA": Capacidad Local (Salón) = 24 | Capacidad Vereda = 24

const SHEET_RESERVAS = 'Respuestas de formulario 1';
const CAPACIDAD_TOTAL = 48; // 24 salón + 24 vereda

function getAuth() {
  const credJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!credJson || credJson === 'PENDIENTE') return null;
  try {
    const credentials = JSON.parse(credJson);
    return new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets']
    });
  } catch {
    return null;
  }
}

function getSheetId() {
  const id = process.env.GOOGLE_SHEETS_ID;
  if (!id || id === 'PENDIENTE') return null;
  return id;
}

// Normaliza fecha a formato DD/MM/YYYY para comparar
function normalizarFecha(fechaStr) {
  if (!fechaStr) return null;

  // Intenta parsear DD/MM/YYYY o D/M/YYYY
  const match = fechaStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) {
    return `${match[1].padStart(2, '0')}/${match[2].padStart(2, '0')}/${match[3]}`;
  }

  // Intenta parsear timestamp "DD/MM/YYYY HH:MM:SS"
  const matchTs = fechaStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s/);
  if (matchTs) {
    return `${matchTs[1].padStart(2, '0')}/${matchTs[2].padStart(2, '0')}/${matchTs[3]}`;
  }

  return fechaStr;
}

// ─────────────────────────────────────────────
// VERIFICAR DISPONIBILIDAD
// ─────────────────────────────────────────────
export async function verificarDisponibilidad(fecha, cantidadPersonas) {
  const auth = getAuth();
  const sheetId = getSheetId();

  if (!auth || !sheetId) {
    return {
      disponible: true,
      personas_actuales: 0,
      capacidad_total: CAPACIDAD_TOTAL,
      mensaje: 'No se pudo verificar disponibilidad en tiempo real. Se registrará la reserva de todas formas.'
    };
  }

  try {
    const sheets = google.sheets({ version: 'v4', auth });
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `${SHEET_RESERVAS}!A:K`
    });

    const rows = res.data.values || [];

    // Si solo hay encabezado o está vacío
    if (rows.length <= 1) {
      return {
        disponible: true,
        personas_actuales: 0,
        capacidad_total: CAPACIDAD_TOTAL,
        lugares_disponibles: CAPACIDAD_TOTAL,
        mensaje: `Hay lugar para ${cantidadPersonas} personas el ${fecha}.`
      };
    }

    const fechaNorm = normalizarFecha(fecha);
    let totalPersonas = 0;

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      // Columna F (índice 5): Día de la reserva
      const fechaFila = normalizarFecha(row[5] || '');
      // Columna E (índice 4): Cantidad de personas
      const personas = parseInt(row[4] || '0', 10);

      if (fechaFila === fechaNorm && !isNaN(personas)) {
        totalPersonas += personas;
      }
    }

    const disponibles = CAPACIDAD_TOTAL - totalPersonas;
    const disponible = disponibles >= cantidadPersonas;

    return {
      disponible,
      personas_actuales: totalPersonas,
      capacidad_total: CAPACIDAD_TOTAL,
      lugares_disponibles: Math.max(0, disponibles),
      mensaje: disponible
        ? `Hay lugar para ${cantidadPersonas} personas el ${fecha}. Actualmente hay ${totalPersonas} personas reservadas (capacidad total: ${CAPACIDAD_TOTAL}).`
        : `No hay disponibilidad para ${cantidadPersonas} personas el ${fecha}. Solo quedan ${Math.max(0, disponibles)} lugares libres.`
    };
  } catch (error) {
    console.error('Error verificando disponibilidad:', error);
    return {
      disponible: true,
      personas_actuales: 0,
      capacidad_total: CAPACIDAD_TOTAL,
      mensaje: 'No se pudo verificar disponibilidad. Se registrará la reserva de todas formas.'
    };
  }
}

// ─────────────────────────────────────────────
// REGISTRAR RESERVA
// ─────────────────────────────────────────────
export async function registrarReserva(datos) {
  const { nombre, telefono, personas, fecha, hora, comentarios, seña_info } = datos;

  const auth = getAuth();
  const sheetId = getSheetId();

  if (!auth || !sheetId) {
    return {
      success: false,
      mensaje: 'Sistema de registro no configurado todavía. Por favor anotá la reserva manualmente.'
    };
  }

  try {
    const sheets = google.sheets({ version: 'v4', auth });

    const timestamp = new Date().toLocaleString('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    // Columnas del sheet:
    // A: Marca temporal | B: Puntuación (vacío) | C: Nombre | D: Teléfono
    // E: Personas | F: Día de reserva | G: Horario | H: Comentarios | I: Seña?
    const fila = [
      timestamp,    // A
      '',           // B (Puntuación - vacío)
      nombre,       // C
      telefono,     // D
      personas,     // E
      fecha,        // F
      hora,         // G
      comentarios,  // H
      seña_info     // I
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: `${SHEET_RESERVAS}!A:I`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [fila] }
    });

    return {
      success: true,
      mensaje: `Reserva registrada para ${nombre} — ${personas} persona${personas > 1 ? 's' : ''} el ${fecha} a las ${hora}.`
    };
  } catch (error) {
    console.error('Error registrando reserva:', error);
    return {
      success: false,
      mensaje: 'No se pudo registrar la reserva en el sistema. Por favor anotala manualmente.'
    };
  }
}
