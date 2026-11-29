// Lingue del sito: italiano, francese, tedesco, spagnolo.
// La lingua si sceglie in alto a destra; viene ricordata sul dispositivo. Al primo accesso si usa quella del browser.
export const LANGS = ['it', 'fr', 'de', 'es'];
const LOCALE = { it: 'it-CH', fr: 'fr-CH', de: 'de-CH', es: 'es-ES' };

function pickLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (LANGS.includes(q)) { try { localStorage.setItem('vitralia-lang', q); } catch (e) {} return q; }
  try { const s = localStorage.getItem('vitralia-lang'); if (LANGS.includes(s)) return s; } catch (e) {}
  const nav = (navigator.languages || [navigator.language || 'it']).map((l) => String(l).slice(0, 2).toLowerCase());
  return nav.find((l) => LANGS.includes(l)) || 'it';
}
export const lang = pickLang();
export const locale = LOCALE[lang];

// testo con segnaposto {nome}
export function t(key, vars) {
  const e = S[key]; let s = e ? (e[lang] ?? e.it) : key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? ''));
  return s;
}
// voce tradotta di un elenco (funzionalità, settori, sale…), con ripiego sul testo originale
export const tr = (group, id, field, fallback) => (D[group]?.[id]?.[field]?.[lang]) ?? fallback;

const S = {
  audio: { it: 'Audio', fr: 'Son', de: 'Ton', es: 'Audio' },
  audioOn: { it: 'Audio on', fr: 'Son activé', de: 'Ton an', es: 'Audio activado' },
  skip: { it: 'Salta', fr: 'Passer', de: 'Überspringen', es: 'Saltar' },
  enterLab: { it: 'Entra nel laboratorio', fr: 'Entrez dans le laboratoire', de: 'Labor betreten', es: 'Entra en el laboratorio' },
  enterV: { it: 'Entra nella V', fr: 'Entrez dans le V', de: 'Treten Sie ins V ein', es: 'Entra en la V' },
  chooseDept: { it: 'Scegli il tuo reparto.', fr: 'Choisissez votre département.', de: 'Wählen Sie Ihre Abteilung.', es: 'Elige tu departamento.' },
  yourFeatures: { it: 'Le tue funzionalità', fr: 'Vos fonctionnalités', de: 'Ihre Funktionen', es: 'Tus funcionalidades' },
  chooseSeat: { it: 'Scegli la tua postazione.', fr: 'Choisissez votre poste.', de: 'Wählen Sie Ihren Arbeitsplatz.', es: 'Elige tu puesto.' },
  bookingOff: { it: 'Prenotazioni momentaneamente non disponibili.', fr: 'Réservations momentanément indisponibles.', de: 'Buchungen vorübergehend nicht verfügbar.', es: 'Reservas no disponibles por el momento.' },
  free: { it: 'Libera', fr: 'Libre', de: 'Frei', es: 'Libre' },
  occupied: { it: 'Occupata', fr: 'Occupé', de: 'Belegt', es: 'Ocupado' },
  freeStart: { it: 'Libera · avvio {d}', fr: 'Libre · début {d}', de: 'Frei · Start {d}', es: 'Libre · inicio {d}' },
  seat: { it: 'Postazione', fr: 'Poste', de: 'Arbeitsplatz', es: 'Puesto' },
  departments: { it: 'Reparti', fr: 'Départements', de: 'Abteilungen', es: 'Departamentos' },
  siteReady: { it: 'Il tuo sito è pronto. Ora lo facciamo decollare.', fr: 'Votre site est prêt. Faisons-le décoller.', de: 'Ihre Website ist fertig. Jetzt hebt sie ab.', es: 'Tu sitio está listo. Ahora lo hacemos despegar.' },
  takeoffYour: { it: 'Il tuo sito decolla.', fr: 'Votre site décolle.', de: 'Ihre Website hebt ab.', es: 'Tu sitio despega.' },
  takeoffDemo: { it: 'Anteprima: decollo.', fr: 'Aperçu : décollage.', de: 'Vorschau: Start.', es: 'Vista previa: despegue.' },
  takeoff: { it: 'Decollo.', fr: 'Décollage.', de: 'Start.', es: 'Despegue.' },
  yourSite: { it: 'Il tuo sito', fr: 'Votre site', de: 'Ihre Website', es: 'Tu sitio' },
  siteOf: { it: 'Il sito di {n}', fr: 'Le site de {n}', de: 'Die Website von {n}', es: 'El sitio de {n}' },
  // carta d'imbarco
  boardingPass: { it: "CARTA D'IMBARCO", fr: "CARTE D'EMBARQUEMENT", de: 'BORDKARTE', es: 'TARJETA DE EMBARQUE' },
  offSub: { it: 'Il tuo business oggi', fr: "Votre entreprise aujourd'hui", de: 'Ihr Unternehmen heute', es: 'Tu negocio hoy' },
  topSub: { it: 'Online, trovato, scelto', fr: 'En ligne, trouvé, choisi', de: 'Online, gefunden, gewählt', es: 'Online, encontrado, elegido' },
  fDept: { it: 'Reparto', fr: 'Département', de: 'Abteilung', es: 'Departamento' },
  fSlot: { it: 'Postazione', fr: 'Poste', de: 'Arbeitsplatz', es: 'Puesto' },
  fStart: { it: 'Data di avvio', fr: 'Date de début', de: 'Startdatum', es: 'Fecha de inicio' },
  fOnline: { it: 'Online il', fr: 'En ligne le', de: 'Online am', es: 'Online el' },
  fPrice: { it: 'Prezzo', fr: 'Prix', de: 'Preis', es: 'Precio' },
  fDeposit: { it: 'Acconto', fr: 'Acompte', de: 'Anzahlung', es: 'Anticipo' },
  demoNote: { it: 'Postazioni e date dimostrative.', fr: 'Postes et dates de démonstration.', de: 'Arbeitsplätze und Daten zur Demonstration.', es: 'Puestos y fechas de demostración.' },
  go: { it: 'Prendi il volo', fr: 'Prenez votre envol', de: 'Heben Sie ab', es: 'Despega' },
  goSub: { it: "Paga l'acconto e avvia il tuo progetto", fr: "Payez l'acompte et lancez votre projet", de: 'Anzahlung leisten und Projekt starten', es: 'Paga el anticipo e inicia tu proyecto' },
  meet: { it: 'Richiedi un incontro', fr: 'Demander un rendez-vous', de: 'Termin anfragen', es: 'Solicita una reunión' },
  meetSub: { it: 'Prezzo e tempi si definiscono insieme', fr: 'Prix et délais se définissent ensemble', de: 'Preis und Zeitplan legen wir gemeinsam fest', es: 'Precio y plazos se definen juntos' },
  toPremium: { it: 'Passa a Premium', fr: 'Passer à Premium', de: 'Zu Premium wechseln', es: 'Pasa a Premium' },
  changeDept: { it: 'Cambia reparto', fr: 'Changer de département', de: 'Abteilung wechseln', es: 'Cambiar de departamento' },
  changeChoice: { it: 'Cambia scelta', fr: 'Modifier le choix', de: 'Auswahl ändern', es: 'Cambiar elección' },
  yourSiteList: { it: 'Il tuo sito: {l}', fr: 'Votre site : {l}', de: 'Ihre Website: {l}', es: 'Tu sitio: {l}' },
  from: { it: 'Da', fr: 'Dès', de: 'Ab', es: 'Desde' },
  onRequest: { it: 'Su richiesta', fr: 'Sur demande', de: 'Auf Anfrage', es: 'Bajo petición' },
  // pagamento
  customTitle: { it: 'Progetto su misura', fr: 'Projet sur mesure', de: 'Massgeschneidertes Projekt', es: 'Proyecto a medida' },
  customTxt: { it: 'Per i progetti speciali prezzo, tempi e postazione si definiscono insieme. Nessun acconto ora.', fr: 'Pour les projets spéciaux, prix, délais et poste se définissent ensemble. Aucun acompte maintenant.', de: 'Bei Sonderprojekten legen wir Preis, Zeitplan und Arbeitsplatz gemeinsam fest. Jetzt keine Anzahlung.', es: 'En los proyectos especiales, precio, plazos y puesto se definen juntos. Sin anticipo ahora.' },
  writeUs: { it: 'Scrivici', fr: 'Écrivez-nous', de: 'Schreiben Sie uns', es: 'Escríbenos' },
  noContact: { it: 'Contatto non ancora configurato.', fr: 'Contact pas encore configuré.', de: 'Kontakt noch nicht eingerichtet.', es: 'Contacto aún no configurado.' },
  demoTitle: { it: 'Modalità dimostrativa', fr: 'Mode démonstration', de: 'Demo-Modus', es: 'Modo demostración' },
  demoTxt: { it: 'I pagamenti non sono ancora attivi su questo sito: nessun addebito e nessuna prenotazione. Puoi vedere come prosegue il viaggio.', fr: "Les paiements ne sont pas encore actifs sur ce site : aucun débit et aucune réservation. Vous pouvez voir la suite du voyage.", de: 'Zahlungen sind auf dieser Website noch nicht aktiv: keine Belastung und keine Buchung. Sie können sehen, wie die Reise weitergeht.', es: 'Los pagos aún no están activos en este sitio: ningún cargo y ninguna reserva. Puedes ver cómo sigue el viaje.' },
  demoBtn: { it: 'Guarda il lancio (demo)', fr: 'Voir le décollage (démo)', de: 'Start ansehen (Demo)', es: 'Ver el despegue (demo)' },
  demoFine: { it: "In produzione l'acconto si paga su Stripe (carta o TWINT) e il lancio parte solo dopo la conferma del pagamento.", fr: "En production, l'acompte se paie sur Stripe (carte ou TWINT) et le décollage ne part qu'après la confirmation du paiement.", de: 'Im Live-Betrieb wird die Anzahlung über Stripe (Karte oder TWINT) bezahlt, und der Start erfolgt erst nach der Zahlungsbestätigung.', es: 'En producción el anticipo se paga en Stripe (tarjeta o TWINT) y el despegue solo empieza tras la confirmación del pago.' },
  liveTitle: { it: 'Avvia il tuo progetto', fr: 'Lancez votre projet', de: 'Starten Sie Ihr Projekt', es: 'Inicia tu proyecto' },
  liveTxt: { it: 'Acconto del {p}% su una pagina di pagamento sicura Stripe. La postazione resta riservata per 30 minuti.', fr: 'Acompte de {p} % sur une page de paiement sécurisée Stripe. Le poste reste réservé 30 minutes.', de: 'Anzahlung von {p} % auf einer sicheren Stripe-Zahlungsseite. Der Arbeitsplatz bleibt 30 Minuten reserviert.', es: 'Anticipo del {p} % en una página de pago segura de Stripe. El puesto queda reservado 30 minutos.' },
  payBtn: { it: "Paga l'acconto", fr: "Payer l'acompte", de: 'Anzahlung bezahlen', es: 'Pagar el anticipo' },
  payFine: { it: 'Carta o TWINT. Il volo parte quando il pagamento è confermato.', fr: 'Carte ou TWINT. Le vol part une fois le paiement confirmé.', de: 'Karte oder TWINT. Der Flug startet, sobald die Zahlung bestätigt ist.', es: 'Tarjeta o TWINT. El vuelo despega cuando se confirma el pago.' },
  checking: { it: 'Verifica della disponibilità…', fr: 'Vérification de la disponibilité…', de: 'Verfügbarkeit wird geprüft…', es: 'Comprobando la disponibilidad…' },
  payUnavailable: { it: 'Pagamento non disponibile in questo momento.', fr: 'Paiement indisponible pour le moment.', de: 'Zahlung derzeit nicht verfügbar.', es: 'Pago no disponible en este momento.' },
  cancel: { it: 'Annulla', fr: 'Annuler', de: 'Abbrechen', es: 'Cancelar' },
  verifying: { it: 'Verifica del pagamento…', fr: 'Vérification du paiement…', de: 'Zahlung wird geprüft…', es: 'Verificando el pago…' },
  notConfirmed: { it: 'Il pagamento non risulta confermato. Nessun addebito definitivo.', fr: "Le paiement n'est pas confirmé. Aucun débit définitif.", de: 'Die Zahlung ist nicht bestätigt. Keine endgültige Belastung.', es: 'El pago no consta como confirmado. Ningún cargo definitivo.' },
  cantVerify: { it: 'Non riusciamo a verificare il pagamento. Ti scriveremo noi per confermare.', fr: 'Nous ne parvenons pas à vérifier le paiement. Nous vous écrirons pour confirmer.', de: 'Wir können die Zahlung nicht prüfen. Wir schreiben Ihnen zur Bestätigung.', es: 'No logramos verificar el pago. Te escribiremos para confirmarlo.' },
  // finale
  orbitA: { it: 'IL TUO SITO', fr: 'VOTRE SITE', de: 'IHRE WEBSITE', es: 'TU SITIO' },
  orbitB: { it: 'È IN', fr: 'EST EN', de: 'IST IM', es: 'ESTÁ EN' },
  orbitC: { it: 'ORBITA.', fr: 'ORBITE.', de: 'ORBIT.', es: 'ÓRBITA.' },
  demoOrder: { it: 'Anteprima dimostrativa: nessun ordine è stato creato.', fr: "Aperçu de démonstration : aucune commande n'a été créée.", de: 'Demo-Vorschau: Es wurde keine Bestellung erstellt.', es: 'Vista previa de demostración: no se ha creado ningún pedido.' },
  again: { it: 'Ricomincia il viaggio', fr: 'Recommencer le voyage', de: 'Reise neu starten', es: 'Reiniciar el viaje' },
  noGl: { it: 'Il tuo dispositivo non supporta la grafica 3D necessaria per l’esperienza completa.', fr: "Votre appareil ne prend pas en charge les graphismes 3D nécessaires à l'expérience complète.", de: 'Ihr Gerät unterstützt die für das vollständige Erlebnis nötige 3D-Grafik nicht.', es: 'Tu dispositivo no admite los gráficos 3D necesarios para la experiencia completa.' },
  // configuratore
  q1: { it: 'Che attività hai?', fr: 'Quelle est votre activité ?', de: 'Was für ein Unternehmen haben Sie?', es: '¿Qué negocio tienes?' },
  q1sub: { it: 'Poi visitiamo le sale del laboratorio: in ognuna si prepara un pezzo del tuo sito.', fr: 'Ensuite, nous visitons les salles du laboratoire : dans chacune, on prépare une partie de votre site.', de: 'Dann besuchen wir die Räume des Labors: In jedem entsteht ein Teil Ihrer Website.', es: 'Luego visitamos las salas del laboratorio: en cada una se prepara una parte de tu sitio.' },
  bizName: { it: "Nome dell'attività", fr: "Nom de l'entreprise", de: 'Name des Unternehmens', es: 'Nombre del negocio' },
  bizPh: { it: 'Es. Caffè Lago', fr: 'Ex. Café du Lac', de: 'z. B. Café am See', es: 'Ej. Café del Lago' },
  visit: { it: 'Visita le sale', fr: 'Visiter les salles', de: 'Räume besichtigen', es: 'Visita las salas' },
  visitSub: { it: '{n} sale, un pezzo del sito in ognuna', fr: '{n} salles, une partie du site dans chacune', de: '{n} Räume, in jedem ein Teil der Website', es: '{n} salas, una parte del sitio en cada una' },
  chooseSelf: { it: 'Scegli tu il reparto', fr: 'Choisir le département', de: 'Abteilung selbst wählen', es: 'Elige tú el departamento' },
  roomOf: { it: 'Sala {i} di {n} · reparto {p}', fr: 'Salle {i} sur {n} · département {p}', de: 'Raum {i} von {n} · Abteilung {p}', es: 'Sala {i} de {n} · departamento {p}' },
  tapPieces: { it: 'Tocca i pezzi sulla postazione per accenderli.', fr: 'Touchez les éléments du poste pour les activer.', de: 'Tippen Sie auf die Elemente der Station, um sie zu aktivieren.', es: 'Toca las piezas del puesto para activarlas.' },
  recommended: { it: 'Pacchetto consigliato', fr: 'Forfait recommandé', de: 'Empfohlenes Paket', es: 'Paquete recomendado' },
  allIncluded: { it: 'Tutto quello che hai scelto è incluso.', fr: 'Tout ce que vous avez choisi est inclus.', de: 'Alles Gewählte ist enthalten.', es: 'Todo lo que has elegido está incluido.' },
  forList: { it: 'Per {l}', fr: 'Pour {l}', de: 'Für {l}', es: 'Para {l}' },
  seatsFree: { it: '{n} postazioni libere', fr: '{n} postes libres', de: '{n} freie Arbeitsplätze', es: '{n} puestos libres' },
  seatFree1: { it: '1 postazione libera', fr: '1 poste libre', de: '1 freier Arbeitsplatz', es: '1 puesto libre' },
  demoData: { it: '(dati dimostrativi)', fr: '(données de démonstration)', de: '(Demodaten)', es: '(datos de demostración)' },
  noSeats: { it: 'Nessuna postazione libera al momento', fr: 'Aucun poste libre pour le moment', de: 'Derzeit kein freier Arbeitsplatz', es: 'Ningún puesto libre por ahora' },
  choose: { it: 'Scegli {p}', fr: 'Choisir {p}', de: '{p} wählen', es: 'Elige {p}' },
  nextRoom: { it: 'Sala successiva', fr: 'Salle suivante', de: 'Nächster Raum', es: 'Sala siguiente' },
  prevRoom: { it: 'Sala precedente', fr: 'Salle précédente', de: 'Vorheriger Raum', es: 'Sala anterior' },
  assemble: { it: 'Assembla il tuo sito', fr: 'Assembler votre site', de: 'Website zusammensetzen', es: 'Monta tu sitio' },
  draft: { it: 'Elenco funzionalità in bozza.', fr: 'Liste des fonctionnalités provisoire.', de: 'Funktionsliste im Entwurf.', es: 'Lista de funcionalidades provisional.' },
  ready: { it: 'Il tuo sito è pronto', fr: 'Votre site est prêt', de: 'Ihre Website ist fertig', es: 'Tu sitio está listo' },
  proposal: { it: 'Ricevi la proposta per questo sito.', fr: 'Recevez la proposition pour ce site.', de: 'Erhalten Sie das Angebot für diese Website.', es: 'Recibe la propuesta para este sitio.' },
  fullName: { it: 'Nome e cognome', fr: 'Prénom et nom', de: 'Vor- und Nachname', es: 'Nombre y apellido' },
  email: { it: 'Email', fr: 'E-mail', de: 'E-Mail', es: 'Correo electrónico' },
  phone: { it: 'Telefono', fr: 'Téléphone', de: 'Telefon', es: 'Teléfono' },
  optional: { it: '(facoltativo)', fr: '(facultatif)', de: '(optional)', es: '(opcional)' },
  notes: { it: 'Qualcosa da aggiungere?', fr: 'Quelque chose à ajouter ?', de: 'Möchten Sie etwas hinzufügen?', es: '¿Algo que añadir?' },
  consent: { it: 'Acconsento a essere ricontattato da Vitralia Web Studio per questa richiesta.', fr: 'J’accepte d’être recontacté par Vitralia Web Studio pour cette demande.', de: 'Ich bin einverstanden, dass Vitralia Web Studio mich zu dieser Anfrage kontaktiert.', es: 'Acepto que Vitralia Web Studio me contacte por esta solicitud.' },
  send: { it: 'Invia e vai al reparto {p}', fr: 'Envoyer et aller au département {p}', de: 'Senden und zur Abteilung {p}', es: 'Enviar e ir al departamento {p}' },
  sendSub: { it: 'Poi scegli la tua postazione', fr: 'Puis choisissez votre poste', de: 'Dann wählen Sie Ihren Arbeitsplatz', es: 'Luego elige tu puesto' },
  skipSend: { it: 'Continua senza inviare', fr: 'Continuer sans envoyer', de: 'Ohne Senden fortfahren', es: 'Continuar sin enviar' },
  backRooms: { it: 'Torna alle sale', fr: 'Retour aux salles', de: 'Zurück zu den Räumen', es: 'Volver a las salas' },
  thanks: { it: 'Grazie{n}.', fr: 'Merci{n}.', de: 'Danke{n}.', es: 'Gracias{n}.' },
  thanksTxt: { it: 'Abbiamo ricevuto la tua richiesta. Ora scegli la tua postazione nel reparto {p}.', fr: 'Nous avons reçu votre demande. Choisissez maintenant votre poste dans le département {p}.', de: 'Wir haben Ihre Anfrage erhalten. Wählen Sie jetzt Ihren Arbeitsplatz in der Abteilung {p}.', es: 'Hemos recibido tu solicitud. Ahora elige tu puesto en el departamento {p}.' },
  goDept: { it: 'Vai al reparto {p}', fr: 'Aller au département {p}', de: 'Zur Abteilung {p}', es: 'Ir al departamento {p}' },
  sendErr: { it: 'Invio non riuscito. Riprova tra poco, oppure continua senza inviare.', fr: "L'envoi a échoué. Réessayez dans un instant ou continuez sans envoyer.", de: 'Senden fehlgeschlagen. Versuchen Sie es gleich noch einmal oder fahren Sie ohne Senden fort.', es: 'No se pudo enviar. Inténtalo de nuevo en un momento o continúa sin enviar.' },
  // anteprima del sito del cliente
  pvHome: { it: 'Home', fr: 'Accueil', de: 'Start', es: 'Inicio' },
  pvAbout: { it: 'Chi siamo', fr: 'À propos', de: 'Über uns', es: 'Nosotros' },
  pvShop: { it: 'Shop', fr: 'Boutique', de: 'Shop', es: 'Tienda' },
  pvBook: { it: 'Prenota', fr: 'Réserver', de: 'Buchen', es: 'Reservar' },
  pvNews: { it: 'Novità', fr: 'Actualités', de: 'Neuigkeiten', es: 'Novedades' },
  pvGallery: { it: 'Galleria', fr: 'Galerie', de: 'Galerie', es: 'Galería' },
  pvContact: { it: 'Contatti', fr: 'Contact', de: 'Kontakt', es: 'Contacto' },
  pvLogin: { it: 'Accedi', fr: 'Connexion', de: 'Anmelden', es: 'Acceder' },
  pvBookOnline: { it: 'Prenota online', fr: 'Réservez en ligne', de: 'Online buchen', es: 'Reserva online' },
  pvBuy: { it: 'Acquista', fr: 'Acheter', de: 'Kaufen', es: 'Comprar' },
  pvToShop: { it: 'Vai allo shop', fr: 'Voir la boutique', de: 'Zum Shop', es: 'Ir a la tienda' },
  pvContactUs: { it: 'Contattaci', fr: 'Contactez-nous', de: 'Kontakt aufnehmen', es: 'Contáctanos' },
  pvSend: { it: 'Invia', fr: 'Envoyer', de: 'Senden', es: 'Enviar' },
  pvCustom: { it: '✦ La tua funzione su misura', fr: '✦ Votre fonction sur mesure', de: '✦ Ihre massgeschneiderte Funktion', es: '✦ Tu función a medida' },
  pvSync: { it: '⟳ sincronizzato con il tuo gestionale', fr: '⟳ synchronisé avec votre logiciel de gestion', de: '⟳ mit Ihrer Verwaltungssoftware synchronisiert', es: '⟳ sincronizado con tu software de gestión' },
  pvYourBiz: { it: 'La tua attività', fr: 'Votre entreprise', de: 'Ihr Unternehmen', es: 'Tu negocio' },
  pvCity: { it: 'la tua città', fr: 'votre ville', de: 'Ihre Stadt', es: 'tu ciudad' },
};

// elenchi tradotti per id
const D = {
  rooms: {
    start: { name: { it: 'Sala Fondamenta', fr: 'Salle Fondations', de: 'Raum Fundament', es: 'Sala Cimientos' }, sub: { it: 'Le basi del tuo sito', fr: 'Les bases de votre site', de: 'Die Grundlagen Ihrer Website', es: 'Las bases de tu sitio' } },
    business: { name: { it: 'Sala Visibilità', fr: 'Salle Visibilité', de: 'Raum Sichtbarkeit', es: 'Sala Visibilidad' }, sub: { it: 'Farti trovare e scegliere', fr: 'Être trouvé et choisi', de: 'Gefunden und gewählt werden', es: 'Que te encuentren y te elijan' } },
    premium: { name: { it: 'Sala Espansione', fr: 'Salle Expansion', de: 'Raum Expansion', es: 'Sala Expansión' }, sub: { it: 'Vendere, incassare, parlare più lingue', fr: 'Vendre, encaisser, parler plusieurs langues', de: 'Verkaufen, kassieren, mehrere Sprachen sprechen', es: 'Vender, cobrar, hablar varios idiomas' } },
    custom: { name: { it: 'Sala Su misura', fr: 'Salle Sur mesure', de: 'Raum Massarbeit', es: 'Sala A medida' }, sub: { it: 'Quello che ancora non esiste', fr: "Ce qui n'existe pas encore", de: 'Was es noch nicht gibt', es: 'Lo que aún no existe' } },
  },
  packages: {
    start: { desc: { it: 'Sito con una lingua a scelta', fr: 'Site avec une langue au choix', de: 'Website mit einer Sprache nach Wahl', es: 'Sitio con un idioma a elegir' } },
    business: { desc: { it: 'Per aziende che vogliono crescere', fr: 'Pour les entreprises qui veulent grandir', de: 'Für Unternehmen, die wachsen wollen', es: 'Para empresas que quieren crecer' } },
    premium: { desc: { it: 'Lingue illimitate', fr: 'Langues illimitées', de: 'Unbegrenzte Sprachen', es: 'Idiomas ilimitados' } },
    custom: { name: { it: 'Su misura', fr: 'Sur mesure', de: 'Massgeschneidert', es: 'A medida' }, desc: { it: 'Progetti speciali', fr: 'Projets spéciaux', de: 'Sonderprojekte', es: 'Proyectos especiales' } },
  },
  sectors: {
    'Ristorante / bar': { label: { it: 'Ristorante / bar', fr: 'Restaurant / bar', de: 'Restaurant / Bar', es: 'Restaurante / bar' } },
    Negozio: { label: { it: 'Negozio', fr: 'Magasin', de: 'Geschäft', es: 'Tienda' } },
    'Studio / professionista': { label: { it: 'Studio / professionista', fr: 'Cabinet / indépendant', de: 'Praxis / Freiberuf', es: 'Estudio / profesional' } },
    'Hotel / turismo': { label: { it: 'Hotel / turismo', fr: 'Hôtel / tourisme', de: 'Hotel / Tourismus', es: 'Hotel / turismo' } },
    'Salute / benessere': { label: { it: 'Salute / benessere', fr: 'Santé / bien-être', de: 'Gesundheit / Wellness', es: 'Salud / bienestar' } },
    'Artigiano / servizi': { label: { it: 'Artigiano / servizi', fr: 'Artisan / services', de: 'Handwerk / Dienstleistungen', es: 'Artesano / servicios' } },
    Altro: { label: { it: 'Altro', fr: 'Autre', de: 'Andere', es: 'Otro' } },
  },
  hero: {
    'Ristorante / bar': { h: { it: 'Il gusto che ti aspetta', fr: 'Le goût qui vous attend', de: 'Genuss, der auf Sie wartet', es: 'El sabor que te espera' }, cta: { it: 'Prenota un tavolo', fr: 'Réserver une table', de: 'Tisch reservieren', es: 'Reserva una mesa' } },
    Negozio: { h: { it: 'Le novità sono arrivate', fr: 'Les nouveautés sont arrivées', de: 'Die Neuheiten sind da', es: 'Han llegado las novedades' }, cta: { it: 'Scopri i prodotti', fr: 'Découvrir les produits', de: 'Produkte entdecken', es: 'Descubre los productos' } },
    'Studio / professionista': { h: { it: 'Competenza al tuo servizio', fr: 'Une expertise à votre service', de: 'Kompetenz für Sie', es: 'Experiencia a tu servicio' }, cta: { it: 'Fissa un appuntamento', fr: 'Prendre rendez-vous', de: 'Termin vereinbaren', es: 'Pide una cita' } },
    'Hotel / turismo': { h: { it: 'Il tuo soggiorno inizia qui', fr: 'Votre séjour commence ici', de: 'Ihr Aufenthalt beginnt hier', es: 'Tu estancia empieza aquí' }, cta: { it: 'Verifica disponibilità', fr: 'Vérifier les disponibilités', de: 'Verfügbarkeit prüfen', es: 'Consulta disponibilidad' } },
    'Salute / benessere': { h: { it: 'Prenditi cura di te', fr: 'Prenez soin de vous', de: 'Gönnen Sie sich etwas', es: 'Cuídate' }, cta: { it: 'Prenota un trattamento', fr: 'Réserver un soin', de: 'Behandlung buchen', es: 'Reserva un tratamiento' } },
    'Artigiano / servizi': { h: { it: "Lavori fatti a regola d'arte", fr: 'Un travail dans les règles de l’art', de: 'Arbeit nach allen Regeln der Kunst', es: 'Trabajos bien hechos' }, cta: { it: 'Richiedi un preventivo', fr: 'Demander un devis', de: 'Offerte anfragen', es: 'Pide un presupuesto' } },
    Altro: { h: { it: 'Benvenuti', fr: 'Bienvenue', de: 'Willkommen', es: 'Bienvenidos' }, cta: { it: 'Scopri di più', fr: 'En savoir plus', de: 'Mehr erfahren', es: 'Descubre más' } },
  },
  features: {
    pages: { label: { it: 'Sito vetrina', fr: 'Site vitrine', de: 'Präsentationswebsite', es: 'Sitio escaparate' }, sub: { it: 'Le pagine essenziali', fr: 'Les pages essentielles', de: 'Die wichtigsten Seiten', es: 'Las páginas esenciales' } },
    contact: { label: { it: 'Modulo contatti', fr: 'Formulaire de contact', de: 'Kontaktformular', es: 'Formulario de contacto' }, sub: { it: 'I clienti ti scrivono dal sito', fr: 'Vos clients vous écrivent depuis le site', de: 'Kunden schreiben Ihnen über die Website', es: 'Tus clientes te escriben desde el sitio' } },
    map: { label: { it: 'Mappa e indicazioni', fr: 'Carte et itinéraire', de: 'Karte und Anfahrt', es: 'Mapa e indicaciones' }, sub: { it: 'Ti trovano subito', fr: 'On vous trouve tout de suite', de: 'Man findet Sie sofort', es: 'Te encuentran enseguida' } },
    whatsapp: { label: { it: 'Pulsante WhatsApp', fr: 'Bouton WhatsApp', de: 'WhatsApp-Button', es: 'Botón de WhatsApp' }, sub: { it: 'Un tocco e ti scrivono', fr: 'Un geste et ils vous écrivent', de: 'Ein Tipp und man schreibt Ihnen', es: 'Un toque y te escriben' } },
    blog: { label: { it: 'Blog / novità', fr: 'Blog / actualités', de: 'Blog / Neuigkeiten', es: 'Blog / novedades' }, sub: { it: 'Racconti cosa succede', fr: 'Racontez ce qui se passe', de: 'Erzählen Sie, was passiert', es: 'Cuentas lo que pasa' } },
    booking: { label: { it: 'Prenotazioni online', fr: 'Réservations en ligne', de: 'Online-Buchungen', es: 'Reservas online' }, sub: { it: 'Prenotano da soli, 24 ore su 24', fr: 'Ils réservent seuls, 24 h sur 24', de: 'Buchung rund um die Uhr', es: 'Reservan solos, las 24 horas' } },
    seo: { label: { it: 'SEO locale', fr: 'SEO local', de: 'Lokales SEO', es: 'SEO local' }, sub: { it: 'Ti trovano su Google', fr: 'On vous trouve sur Google', de: 'Man findet Sie auf Google', es: 'Te encuentran en Google' } },
    gallery: { label: { it: 'Galleria / portfolio', fr: 'Galerie / portfolio', de: 'Galerie / Portfolio', es: 'Galería / portafolio' }, sub: { it: 'Mostri i tuoi lavori', fr: 'Montrez vos réalisations', de: 'Zeigen Sie Ihre Arbeiten', es: 'Muestras tus trabajos' } },
    langs: { label: { it: 'Più lingue', fr: 'Plusieurs langues', de: 'Mehrere Sprachen', es: 'Varios idiomas' }, sub: { it: 'Lingue illimitate', fr: 'Langues illimitées', de: 'Unbegrenzte Sprachen', es: 'Idiomas ilimitados' } },
    shop: { label: { it: 'Shop online', fr: 'Boutique en ligne', de: 'Online-Shop', es: 'Tienda online' }, sub: { it: 'Vendi i tuoi prodotti', fr: 'Vendez vos produits', de: 'Verkaufen Sie Ihre Produkte', es: 'Vende tus productos' } },
    payments: { label: { it: 'Pagamenti online', fr: 'Paiements en ligne', de: 'Online-Zahlungen', es: 'Pagos online' }, sub: { it: 'Carta e TWINT', fr: 'Carte et TWINT', de: 'Karte und TWINT', es: 'Tarjeta y TWINT' } },
    login: { label: { it: 'Area clienti', fr: 'Espace clients', de: 'Kundenbereich', es: 'Área de clientes' }, sub: { it: 'Accesso con login', fr: 'Accès avec identifiant', de: 'Zugang mit Login', es: 'Acceso con usuario' } },
    integrations: { label: { it: 'Integrazione gestionali', fr: 'Intégration logiciels', de: 'Software-Anbindung', es: 'Integración de software' }, sub: { it: 'Il sito parla con i tuoi sistemi', fr: 'Le site dialogue avec vos systèmes', de: 'Die Website spricht mit Ihren Systemen', es: 'El sitio habla con tus sistemas' } },
    customfx: { label: { it: 'Funzioni su misura', fr: 'Fonctions sur mesure', de: 'Massgeschneiderte Funktionen', es: 'Funciones a medida' }, sub: { it: 'Quello che ancora non esiste', fr: "Ce qui n'existe pas encore", de: 'Was es noch nicht gibt', es: 'Lo que aún no existe' } },
    app: { label: { it: 'App / web app', fr: 'App / web app', de: 'App / Web-App', es: 'App / web app' }, sub: { it: 'Il tuo business in tasca', fr: 'Votre entreprise dans la poche', de: 'Ihr Unternehmen in der Tasche', es: 'Tu negocio en el bolsillo' } },
  },
};
