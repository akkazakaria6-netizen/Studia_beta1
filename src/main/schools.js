/**
 * One entry per school. Everything that depends on a school lives here, so adding another one
 * that runs Moodle means adding an entry (and a timetable reader if it does not use CELCAT).
 */
export const SCHOOLS = {
  vinci: {
    id: 'vinci',
    name: 'Haute École Léonard de Vinci',
    short: 'Vinci',
    account: 'ton adresse @student.vinci.be',
    folder: 'Studia Vinci',
    portal: "MooVin'",
    moodle: 'https://moodle.vinci.be',
    /** Moodle's number for "Se connecter avec son compte Vinci" (Microsoft 365): skips the choice page. */
    sso: 1,
    timetable: { kind: 'celcat', url: 'https://horaire.vinci.be' },
  },
};

export const DEFAULT_SCHOOL = 'vinci';
