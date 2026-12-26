import { createRequire } from "node:module";
import PDFDocument from "pdfkit";
import { longDay, reportNotes, share } from "./reportText.js";

const { resolve } = createRequire(import.meta.url);
const font = (weight) => resolve(`@fontsource/mona-sans/files/mona-sans-latin-${weight}-normal.woff`);

// The site's light colours, which print well.
const INK = "#16191d";
const MUTED = "#5b6271";
const BRAND = "#005ed1";
const LOGO = "#0673f9";
const LINE = "#e1e5ea";
const TRACK = "#edeff3";

const MARGIN = 44;
const FOOTER = 34;

const number = (n) => (n === null ? "-" : String(n));
const percent = (n) => (n === null ? "-" : `${Math.round(n * 10) / 10}%`);

const EVENT_COLUMNS = [
  { title: "Contest, mock or OA", width: 126, read: (e) => e.title, detail: (e) => longDay(e.heldAt) },
  { title: "Counted", read: (e) => number(e.took) },
  { title: "Class", read: (e) => number(e.present) },
  { title: "Home", read: (e) => number(e.home) },
  { title: "NA", read: (e) => number(e.unknown) },
  { title: "Absent", read: (e) => number(e.absent) },
  { title: "No result", read: (e) => number(e.none) },
  { title: "New passes", read: (e) => number(e.firstPasses) },
  { title: "Average", read: (e) => percent(e.average) },
  { title: "Median", read: (e) => percent(e.median) },
  { title: "Highest", read: (e) => percent(e.highest) },
];

// Resolves to the PDF as a Buffer. `report` holds totals only.
export function reportPdf(report) {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true, // page numbers need the page count
    info: { Title: `LCC DSA report: ${report.covers.title}`, Author: "LCC DSA" },
  });
  const chunks = [];
  const done = new Promise((ok, fail) => {
    doc.on("data", (chunk) => chunks.push(chunk)).on("end", () => ok(Buffer.concat(chunks))).on("error", fail);
  });
  doc.registerFont("body", font(400)).registerFont("medium", font(600)).registerFont("bold", font(700));

  const width = doc.page.width - 2 * MARGIN;
  const bottom = doc.page.height - MARGIN - FOOTER;
  let y = MARGIN;

  const type = (name, size, color = INK) => doc.font(name).fontSize(size).fillColor(color);
  const height = (name, size, text, options) => doc.font(name).fontSize(size).heightOfString(text, options);
  // Starts a new page unless `needed` points are left on this one.
  const room = (needed) => {
    if (y + needed <= bottom) return false;
    doc.addPage();
    y = MARGIN;
    return true;
  };
  const heading = (title, about, needed) => {
    room(needed + 60);
    type("bold", 13).text(title, MARGIN, y);
    y += 19;
    if (about) {
      type("body", 9, MUTED).text(about, MARGIN, y, { width });
      y = doc.y;
    }
    y += 12;
  };
  const rule = (at) => doc.moveTo(MARGIN, at).lineTo(MARGIN + width, at).lineWidth(0.75).strokeColor(LINE).stroke();

  // Title
  doc.roundedRect(MARGIN, y, 30, 30, 7).fill(LOGO);
  doc.save().translate(MARGIN, y).scale(30 / 48).path("M17.5 11v26h16").lineWidth(7).lineCap("round").lineJoin("round").strokeColor("#ffffff").stroke().restore();
  const beside = { width: width - 42 };
  type("bold", 19).text(`LCC DSA report: ${report.covers.title}`, MARGIN + 42, y - 1, beside);
  type("body", 9.5, MUTED).text([longDay(report.generatedAt), report.covers.detail].filter(Boolean).join(". "), MARGIN + 42, doc.y, beside);
  y = Math.max(y + 32, doc.y) + 22;

  // Headline numbers
  const tiles = [
    ["Students", report.total],
    ["Joined the site", report.joined],
    ["LeetCode verified", report.verified],
    ...report.stages.slice(0, 2).map((s) => [`Passed M${s.level} ${s.kind}`, s.passed]),
  ];
  const tile = (width - 10 * (tiles.length - 1)) / tiles.length;
  tiles.forEach(([label, value], i) => {
    const x = MARGIN + i * (tile + 10);
    doc.roundedRect(x, y, tile, 58, 6).lineWidth(0.75).strokeColor(LINE).stroke();
    type("body", 8, MUTED).text(label, x + 10, y + 11, { width: tile - 14, lineBreak: false });
    type("bold", 19).text(String(value), x + 10, y + 26, { lineBreak: false });
  });
  y += 86;

  // Steps
  if (report.stages.length) {
    heading("How far the batch has come", `Percentages are of all ${report.total} students.`, 24 * report.steps.length);
    const label = 130;
    const track = width - label - 80;
    for (const step of report.steps) {
      room(24);
      type("medium", 9.5).text(step.label, MARGIN, y + 2, { width: label - 8, lineBreak: false });
      doc.rect(MARGIN + label, y, track, 15).fill(TRACK);
      if (step.count) doc.rect(MARGIN + label, y, Math.max(1, (step.count / report.total) * track), 15).fill(BRAND);
      type("bold", 9.5).text(String(step.count), MARGIN + label + track + 6, y + 2, { width: 34, align: "right", lineBreak: false });
      type("body", 9.5, MUTED).text(share(step.count, report.total), MARGIN + label + track + 42, y + 2, { width: 38, align: "right", lineBreak: false });
      y += 24;
    }
    y += 16;
  }

  // Why students stopped
  if (report.stops.length) {
    heading("Where students stopped", null, 20 * report.stops.length);
    for (const { label, count, reasons } of report.stops) {
      const why = reasons.map((r) => `${r.label}: ${r.count}`).join("   ");
      const row = Math.max(12, height("body", 9.5, why, { width: width - 200 }));
      room(row + 10);
      type("medium", 9.5).text(label, MARGIN, y, { width: 146, lineBreak: false });
      type("bold", 9.5).text(String(count), MARGIN + 146, y, { width: 36, align: "right", lineBreak: false });
      type("body", 9.5, MUTED).text(why, MARGIN + 200, y, { width: width - 200 });
      y += row + 10;
    }
    y += 16;
  }

  const notes = reportNotes(report);
  heading("How to read this", null, 13 * notes.length);
  for (const note of notes) {
    room(24);
    type("body", 8.5, MUTED).text(note, MARGIN, y, { width });
    y = doc.y + 3;
  }
  y += 24;

  // One row per contest, mock and OA
  if (report.events.length) {
    const first = EVENT_COLUMNS[0].width;
    const other = (width - first) / (EVENT_COLUMNS.length - 1);
    const header = () => {
      EVENT_COLUMNS.forEach(({ title }, i) => {
        const options = i ? { width: other - 5, align: "right" } : { width: first };
        const x = i ? MARGIN + first + (i - 1) * other + 5 : MARGIN;
        type("medium", 7.5, MUTED).text(title, x, y + 20 - height("medium", 7.5, title, options), options);
      });
      y += 26;
      rule(y);
    };
    heading("Contests, mocks and OAs", "Counts cover all students. Average, median and highest are of the marks counted.", Math.min(26 + 40 * report.events.length, bottom - MARGIN - 60)); // kept on one page if it fits
    header();
    for (const event of report.events) {
      const title = height("medium", 9, event.title, { width: first - 6 });
      if (room(title + 25)) header();
      EVENT_COLUMNS.forEach(({ read, detail }, i) => {
        if (!i) {
          type("medium", 9).text(read(event), MARGIN, y + 7, { width: first - 6 });
          type("body", 8, MUTED).text(detail(event), MARGIN, y + 8 + title, { width: first - 6, lineBreak: false });
        } else {
          type("body", 9).text(read(event), MARGIN + first + (i - 1) * other, y + 7, { width: other, align: "right", lineBreak: false });
        }
      });
      y += title + 25;
      rule(y);
    }
    y += 28;
  }

  // One small chart per event
  const charts = report.events.filter((e) => e.average !== null);
  if (charts.length) {
    const gap = 24;
    const chart = (width - 2 * gap) / 3;
    const plot = 62;
    const block = plot + 50;
    heading("How the marks were spread", "Students in each ten percent, from 0 on the left to 100 on the right. Every chart has its own scale.", block);
    charts.forEach((event, i) => {
      const column = i % 3;
      if (!column && i) y += block;
      if (!column) room(block);
      const x = MARGIN + column * (chart + gap);
      const most = Math.max(...event.bands);
      const bar = chart / 10;
      type("medium", 8.5).text(event.title, x, y, { width: chart, height: 11, ellipsis: true });
      event.bands.forEach((count, b) => {
        const tall = (count / most) * plot;
        if (count) doc.rect(x + b * bar + 1, y + 26 + plot - tall, bar - 2, tall).fill(BRAND);
        if (count === most) type("body", 7, MUTED).text(String(count), x + b * bar - 6, y + 17 + plot - tall, { width: bar + 12, align: "center", lineBreak: false });
      });
      doc.moveTo(x, y + 26 + plot).lineTo(x + chart, y + 26 + plot).lineWidth(0.75).strokeColor(LINE).stroke();
      type("body", 7, MUTED).text("0", x, y + 30 + plot, { lineBreak: false });
      type("body", 7, MUTED).text("100%", x, y + 30 + plot, { width: chart, align: "right", lineBreak: false });
    });
    y += block + 12;
  }

  const awarded = report.awards.filter((a) => a.count);
  if (awarded.length) {
    heading("Milestones awarded on the site", "An admin awards one after a student has joined and met every requirement.", 20);
    type("body", 9.5).text(awarded.map((a) => `${a.name}: ${a.count}`).join("     "), MARGIN, y, { width });
    y = doc.y + 24;
  }

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page += 1) {
    doc.switchToPage(page);
    doc.page.margins.bottom = 0; // or text this low starts a new page
    const at = doc.page.height - FOOTER;
    type("body", 8, MUTED).text(`LCC DSA report: ${report.covers.title}. Totals only, no student names.`, MARGIN, at, { width: width - 80, height: 10, ellipsis: true });
    type("body", 8, MUTED).text(`Page ${page + 1} of ${count}`, MARGIN, at, { width, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}
