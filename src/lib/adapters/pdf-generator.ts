import fs from "node:fs";
import path from "node:path";
import { PDFDocument, PDFPage, PDFFont, StandardFonts, degrees, rgb } from "pdf-lib";
import { BusinessEntity, ISchedule1Generator, ReturnFiling, WeightCategory } from "./types";
import { calculateVehicleTax, WEIGHT_CATEGORIES } from "../hvut/tax-engine";

const TEMPLATE_CANDIDATES = [
  path.join(process.cwd(), "public", "forms", "f2290_FORMAT.pdf"),
  path.join(process.cwd(), "REFERANCE DOCUMENTS", "f2290_FORMAT.pdf"),
];
const NAVY_INK = rgb(0.06, 0.14, 0.52);

async function loadTemplateDoc(): Promise<PDFDocument> {
  for (const candidate of TEMPLATE_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return PDFDocument.load(fs.readFileSync(candidate), { ignoreEncryption: true });
    }
  }
  const fallback = await PDFDocument.create();
  for (let i = 0; i < 10; i++) {
    fallback.addPage([612, 792]);
  }
  return fallback;
}

function drawCombChars(
  page: PDFPage,
  text: string,
  startX: number,
  y: number,
  stepX: number,
  font: PDFFont,
  size = 9.5,
) {
  const chars = text.split("");
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (!ch || ch === " ") continue;
    const w = font.widthOfTextAtSize(ch, size);
    const x = startX + i * stepX + (stepX - w) / 2;
    page.drawText(ch, {
      x,
      y,
      size,
      font,
      color: NAVY_INK,
    });
  }
}

function splitDollarsCents(amount: number): [string, string] {
  const fixed = Math.max(0, amount).toFixed(2);
  const [dollars, cents] = fixed.split(".");
  return [Number(dollars).toLocaleString("en-US"), cents || "00"];
}

function formatDueDateMmDdYyyy(taxYear: string, firstUsedMonth: number): string {
  const startYear = Number.parseInt(taxYear.split("-")[0] || "2026", 10);
  if (firstUsedMonth === 7) {
    return `08/31/${startYear}`;
  }
  const calendarYear = firstUsedMonth >= 8 ? startYear : startYear + 1;
  const dueMonth = firstUsedMonth === 12 ? 1 : firstUsedMonth + 1;
  const dueYear = firstUsedMonth === 12 ? calendarYear + 1 : calendarYear;
  const lastDay = new Date(dueYear, dueMonth, 0).getDate();
  return `${String(dueMonth).padStart(2, "0")}/${String(lastDay).padStart(2, "0")}/${dueYear}`;
}

const BRAND_BLUE = rgb(0.118, 0.251, 0.686); // #1e40af
const BRAND_NAVY = rgb(0.059, 0.09, 0.165); // #0f172a
const BRAND_AMBER = rgb(0.961, 0.62, 0.043); // #f59e0b
const BRAND_SLATE = rgb(0.278, 0.333, 0.412); // #475569

function drawIrsHvutLogo(page: PDFPage, x: number, y: number, fontBold: PDFFont) {
  // Badge background (46 x 46)
  page.drawRectangle({
    x,
    y,
    width: 46,
    height: 46,
    color: rgb(0.09, 0.19, 0.48),
    borderColor: rgb(0.22, 0.35, 0.72),
    borderWidth: 1,
  });
  // Horizon line
  page.drawLine({
    start: { x: x + 5, y: y + 9 },
    end: { x: x + 41, y: y + 9 },
    thickness: 1,
    color: rgb(0.58, 0.77, 0.99),
    opacity: 0.6,
  });
  // White trailer cargo box
  page.drawRectangle({
    x: x + 6,
    y: y + 15,
    width: 21,
    height: 16,
    color: rgb(1, 1, 1),
  });
  page.drawLine({
    start: { x: x + 9, y: y + 25 },
    end: { x: x + 23, y: y + 25 },
    thickness: 1.8,
    color: BRAND_BLUE,
  });
  page.drawLine({
    start: { x: x + 9, y: y + 20 },
    end: { x: x + 20, y: y + 20 },
    thickness: 1.8,
    color: BRAND_AMBER,
  });
  // Amber tractor cab
  page.drawRectangle({
    x: x + 28,
    y: y + 15,
    width: 11,
    height: 12,
    color: BRAND_AMBER,
  });
  // Cab windshield
  page.drawRectangle({
    x: x + 30,
    y: y + 21,
    width: 7,
    height: 4.5,
    color: rgb(0.86, 0.92, 1),
  });
  // Chassis
  page.drawRectangle({
    x: x + 7,
    y: y + 13,
    width: 33,
    height: 2,
    color: rgb(0.8, 0.84, 0.88),
  });
  // Wheels
  for (const wx of [x + 12, x + 20, x + 34]) {
    page.drawCircle({
      x: wx,
      y: y + 11.5,
      size: 2.8,
      color: BRAND_NAVY,
      borderColor: rgb(0.89, 0.91, 0.94),
      borderWidth: 1.1,
    });
  }

  // Wordmark + Subtitle
  page.drawText("IRS-HVUT", {
    x: x + 56,
    y: y + 20,
    size: 20,
    font: fontBold,
    color: rgb(0.118, 0.227, 0.541),
  });
  page.drawText("2290 TAX FILINGS", {
    x: x + 57,
    y: y + 8,
    size: 8.5,
    font: fontBold,
    color: BRAND_SLATE,
  });
}

function buildCoverGreetingsPage(
  outDoc: PDFDocument,
  filing: ReturnFiling,
  business: BusinessEntity,
  fontRegular: PDFFont,
  fontBold: PDFFont,
) {
  const page = outDoc.addPage([612, 792]);
  drawIrsHvutLogo(page, 72, 692, fontBold);

  // Right-aligned portal contact
  const portalTitle = "IRS-HVUT E-File Portal";
  const portalEmail = "support@irs-hvut.com";
  const tw = fontRegular.widthOfTextAtSize(portalTitle, 10);
  const ew = fontRegular.widthOfTextAtSize(portalEmail, 10);
  page.drawText(portalTitle, { x: 540 - tw, y: 722, size: 10, font: fontRegular, color: BRAND_NAVY });
  page.drawText(portalEmail, { x: 540 - ew, y: 707, size: 10, font: fontRegular, color: BRAND_BLUE });

  let y = 636;
  page.drawText("Greetings ", { x: 72, y, size: 10.5, font: fontBold, color: BRAND_NAVY });
  const gw = fontBold.widthOfTextAtSize("Greetings ", 10.5);
  page.drawText(business.legalName.toUpperCase(), {
    x: 72 + gw,
    y,
    size: 10.5,
    font: fontRegular,
    color: BRAND_BLUE,
  });

  y -= 28;
  page.drawText("Thank you for choosing ", { x: 72, y, size: 10, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
  let cx = 72 + fontRegular.widthOfTextAtSize("Thank you for choosing ", 10);
  page.drawText("IRS-HVUT", { x: cx, y, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
  cx += fontBold.widthOfTextAtSize("IRS-HVUT", 10);
  page.drawText(" as your e-file partner to prepare and report the ", {
    x: cx,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.1, 0.1, 0.1),
  });
  cx += fontRegular.widthOfTextAtSize(" as your e-file partner to prepare and report the ", 10);
  page.drawText("Form 2290 - Heavy", { x: cx, y, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });

  y -= 15;
  page.drawText("Vehicle Use Tax", { x: 72, y, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
  cx = 72 + fontBold.widthOfTextAtSize("Vehicle Use Tax", 10);
  page.drawText(" this time. Hope you had a great experience and clear directions in completing the return.", {
    x: cx,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.1, 0.1, 0.1),
  });
  y -= 15;
  page.drawText("Please refer to the below instruction.", {
    x: 72,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.1, 0.1, 0.1),
  });

  y -= 28;
  page.drawText("Tax Summary:", { x: 72, y, size: 10, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });

  const drawSummaryLine = (label: string, value: string) => {
    y -= 17;
    page.drawText(label, { x: 72, y, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    const lw = fontBold.widthOfTextAtSize(label, 10);
    page.drawText(value, { x: 72 + lw + 4, y, size: 10, font: fontRegular, color: BRAND_BLUE });
  };

  drawSummaryLine("You have chosen to report your taxes:", filing.eFileMethod ? "Electronically" : "Paper");
  drawSummaryLine("Your total tax due to the IRS:", `$ ${filing.netTaxDue.toFixed(2)}`);
  drawSummaryLine("Your credits (if any):", `$${filing.totalCredits.toFixed(2)}`);
  drawSummaryLine("You have chosen to make the payment (if any) to the IRS by:", filing.taxPayment?.method || "EFW");
  drawSummaryLine(
    "Your tax due date is:",
    formatDueDateMmDdYyyy(filing.taxYear, filing.firstUsedMonth),
  );

  y -= 30;
  page.drawText(
    "You must pay the tax on time in full. Please pay your dues before the due date. For EFTPS payments, you",
    { x: 72, y, size: 9.8, font: fontRegular, color: rgb(0.1, 0.1, 0.1) },
  );
  y -= 15;
  page.drawText(
    "must initiate the transaction at least 1 business day before the date the payment is due.",
    { x: 72, y, size: 9.8, font: fontRegular, color: rgb(0.1, 0.1, 0.1) },
  );

  y -= 26;
  page.drawText("This completed form is for your record keeping, do not file it with the IRS.", {
    x: 72,
    y,
    size: 11,
    font: fontRegular,
    color: BRAND_BLUE,
  });

  y -= 28;
  page.drawText("8453-EX - Excise Tax Declaration for an IRS e-file Return", {
    x: 72,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });
  y -= 16;
  page.drawText(
    "We have pre-filled the signature form 8453-EX for you. Do not send the form to the IRS unless you are",
    { x: 72, y, size: 9.8, font: fontRegular, color: rgb(0.1, 0.1, 0.1) },
  );
  y -= 15;
  page.drawText("asked to do so.", { x: 72, y, size: 9.8, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });

  y -= 26;
  page.drawText("Please feel free to talk to us or write to us your queries.", {
    x: 72,
    y,
    size: 9.8,
    font: fontRegular,
    color: rgb(0.1, 0.1, 0.1),
  });
  y -= 22;
  page.drawText("Happy and Safe Trucking!", {
    x: 72,
    y,
    size: 9.8,
    font: fontRegular,
    color: rgb(0.1, 0.1, 0.1),
  });
  y -= 22;
  page.drawText("Team IRS-HVUT", {
    x: 72,
    y,
    size: 9.8,
    font: fontRegular,
    color: rgb(0.1, 0.1, 0.1),
  });
}

function buildStopPage(outDoc: PDFDocument, fontRegular: PDFFont, fontBold: PDFFont) {
  const page = outDoc.addPage([612, 792]);
  const stopText = "STOP";
  const sw = fontBold.widthOfTextAtSize(stopText, 28);
  const sx = (612 - sw) / 2;
  page.drawText(stopText, { x: sx, y: 475, size: 28, font: fontBold, color: rgb(0, 0, 0) });
  page.drawLine({
    start: { x: sx, y: 471 },
    end: { x: sx + sw, y: 471 },
    thickness: 1.8,
    color: rgb(0, 0, 0),
  });
  page.drawText(
    "Keep the form 8453-EX for your records. The IRS will request you to send",
    { x: 88, y: 430, size: 11, font: fontRegular, color: rgb(0, 0, 0) },
  );
  page.drawText("the form, if needed.", {
    x: 88,
    y: 414,
    size: 11,
    font: fontRegular,
    color: rgb(0, 0, 0),
  });
}

function buildForm8453ExPage(
  outDoc: PDFDocument,
  filing: ReturnFiling,
  business: BusinessEntity,
  fontRegular: PDFFont,
  fontBold: PDFFont,
) {
  const page = outDoc.addPage([612, 792]);
  const black = rgb(0, 0, 0);
  const startYr = (filing.taxYear.split("-")[0] || "2026").slice(-2);
  const endYr = (filing.taxYear.split("-")[1] || "2027").slice(-2);

  // Header
  page.drawText("Form", { x: 36, y: 742, size: 8, font: fontRegular, color: black });
  page.drawText("8453-EX", { x: 58, y: 742, size: 14, font: fontBold, color: black });
  page.drawText("(Rev. December 2011)", { x: 36, y: 730, size: 7.5, font: fontRegular, color: black });
  page.drawText("Department of the Treasury", { x: 36, y: 720, size: 7.5, font: fontRegular, color: black });
  page.drawText("Internal Revenue Service", { x: 36, y: 711, size: 7.5, font: fontRegular, color: black });

  page.drawText("Excise Tax Declaration for an IRS e-file Return", {
    x: 165,
    y: 742,
    size: 13,
    font: fontBold,
    color: black,
  });
  page.drawText(
    `For the period beginning July 1 , 20${startYr} , and ending June 30 , 20${endYr} .`,
    { x: 175, y: 728, size: 8.5, font: fontBold, color: black },
  );
  page.drawText("For use with Forms 720, 2290, and 8849.", {
    x: 235,
    y: 718,
    size: 7.5,
    font: fontBold,
    color: black,
  });
  page.drawText("File electronically. Do not file paper copies. See instructions.", {
    x: 198,
    y: 709,
    size: 7.5,
    font: fontBold,
    color: black,
  });
  page.drawText("OMB No. 1545-2082", { x: 498, y: 730, size: 8, font: fontRegular, color: black });

  // Vertical header dividers & bottom border
  page.drawLine({ start: { x: 36, y: 706 }, end: { x: 576, y: 706 }, thickness: 1, color: black });
  page.drawLine({ start: { x: 122, y: 706 }, end: { x: 122, y: 756 }, thickness: 0.75, color: black });
  page.drawLine({ start: { x: 484, y: 706 }, end: { x: 484, y: 756 }, thickness: 0.75, color: black });

  // Name & TIN
  page.drawText("Name (as shown on Form 720, 2290, or 8849)", {
    x: 36,
    y: 697,
    size: 7,
    font: fontRegular,
    color: black,
  });
  page.drawText(business.legalName.toUpperCase(), {
    x: 36,
    y: 684,
    size: 9.5,
    font: fontBold,
    color: BRAND_BLUE,
  });
  page.drawLine({ start: { x: 444, y: 678 }, end: { x: 444, y: 706 }, thickness: 0.75, color: black });
  page.drawText("Taxpayer identification number", {
    x: 450,
    y: 697,
    size: 7,
    font: fontRegular,
    color: black,
  });
  page.drawText(business.ein, { x: 486, y: 684, size: 9.5, font: fontBold, color: BRAND_BLUE });
  page.drawLine({ start: { x: 36, y: 678 }, end: { x: 576, y: 678 }, thickness: 1, color: black });

  // Part I banner
  page.drawRectangle({ x: 36, y: 660, width: 46, height: 14, color: black });
  page.drawText("Part I", { x: 45, y: 663, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("Type of Return and Return Information (Whole dollars only)", {
    x: 90,
    y: 663,
    size: 9,
    font: fontBold,
    color: black,
  });
  page.drawLine({ start: { x: 36, y: 658 }, end: { x: 576, y: 658 }, thickness: 0.8, color: black });

  page.drawText(
    "Check the box for the return for which you are using this Form 8453-EX and enter the applicable amount from the return.",
    { x: 36, y: 646, size: 7.2, font: fontRegular, color: black },
  );

  const is2290 = filing.formType !== "8849_SCH6";
  const is8849 = filing.formType === "8849_SCH6";

  const drawBox = (bx: number, by: number, checked: boolean) => {
    page.drawRectangle({ x: bx, y: by, width: 9, height: 9, borderColor: black, borderWidth: 0.8 });
    if (checked) {
      page.drawText("X", { x: bx + 1.8, y: by + 1.5, size: 8, font: fontBold, color: BRAND_BLUE });
    }
  };

  // Lines 1a, 1b, 1c, 2a, 2b, 3a, 3b
  page.drawText("1a  Form 720  check here", { x: 40, y: 616, size: 8, font: fontBold, color: black });
  drawBox(175, 615, false);
  page.drawText("b  Balance due, if any (Form 720, Part III, line 10) . . . . .", {
    x: 192,
    y: 616,
    size: 8,
    font: fontBold,
    color: black,
  });
  page.drawRectangle({ x: 456, y: 612, width: 120, height: 14, borderColor: black, borderWidth: 0.7 });
  page.drawText("1b", { x: 462, y: 616, size: 7.5, font: fontBold, color: black });

  page.drawText("c  Overpayment, if any (Form 720, Part III, line 11) . . . .", {
    x: 192,
    y: 598,
    size: 8,
    font: fontBold,
    color: black,
  });
  page.drawRectangle({ x: 456, y: 595, width: 120, height: 14, borderColor: black, borderWidth: 0.7 });
  page.drawText("1c", { x: 462, y: 598, size: 7.5, font: fontBold, color: black });

  page.drawText("2a  Form 2290  check here", { x: 40, y: 580, size: 8, font: fontBold, color: black });
  drawBox(175, 579, is2290);
  page.drawText("b  Balance due (Form 2290, line 6) . . . . . . . . . . . . . . .", {
    x: 192,
    y: 580,
    size: 8,
    font: fontBold,
    color: black,
  });
  page.drawRectangle({ x: 456, y: 577, width: 120, height: 14, borderColor: black, borderWidth: 0.7 });
  page.drawText("2b", { x: 462, y: 580, size: 7.5, font: fontBold, color: black });
  if (is2290) {
    const amtStr = filing.netTaxDue.toFixed(2);
    const aw = fontBold.widthOfTextAtSize(amtStr, 8.5);
    page.drawText(amtStr, { x: 568 - aw, y: 580, size: 8.5, font: fontBold, color: BRAND_BLUE });
  }

  page.drawText("3a  Form 8849  check here", { x: 40, y: 562, size: 8, font: fontBold, color: black });
  drawBox(175, 561, is8849);
  page.drawText("b  Total refund (from Schedules 1, 2, 3, 5, 6, or 8) . . . . .", {
    x: 192,
    y: 562,
    size: 8,
    font: fontBold,
    color: black,
  });
  page.drawRectangle({ x: 456, y: 559, width: 120, height: 14, borderColor: black, borderWidth: 0.7 });
  page.drawText("3b", { x: 462, y: 562, size: 7.5, font: fontBold, color: black });
  if (is8849) {
    const refStr = filing.totalCredits.toFixed(2);
    const rw = fontBold.widthOfTextAtSize(refStr, 8.5);
    page.drawText(refStr, { x: 568 - rw, y: 562, size: 8.5, font: fontBold, color: BRAND_BLUE });
  }

  page.drawText(
    "Caution. For line 3b, Schedules 2, 3, 5, and 8 cannot be combined with any other schedules. File a separate Form 8453-EX for each schedule.",
    { x: 36, y: 540, size: 7.2, font: fontRegular, color: black },
  );

  // Part II banner
  page.drawRectangle({ x: 36, y: 512, width: 46, height: 14, color: black });
  page.drawText("Part II", { x: 44, y: 515, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("Declaration of Taxpayer (see instructions)", {
    x: 90,
    y: 515,
    size: 9,
    font: fontBold,
    color: black,
  });
  page.drawLine({ start: { x: 36, y: 510 }, end: { x: 576, y: 510 }, thickness: 0.8, color: black });

  page.drawText("4a", { x: 40, y: 495, size: 8, font: fontBold, color: black });
  drawBox(58, 494, is8849);
  page.drawText("I am requesting a refund on Form 720 or Form 8849.", {
    x: 72,
    y: 495,
    size: 7.5,
    font: fontRegular,
    color: black,
  });

  page.drawText("b", { x: 44, y: 480, size: 8, font: fontBold, color: black });
  drawBox(58, 479, filing.taxPayment?.method === "EFW");
  page.drawText(
    "I authorize the U.S. Treasury and its designated Financial Agent to initiate an electronic funds withdrawal (direct debit) entry to the financial",
    { x: 72, y: 480, size: 7.2, font: fontRegular, color: black },
  );
  page.drawText(
    "institution account indicated in the tax preparation software for payment of the federal taxes owed for the return indicated on lines 1a or 2a.",
    { x: 72, y: 470, size: 7.2, font: fontRegular, color: black },
  );

  page.drawText(
    "Under penalties of perjury, I declare that the information I have given my electronic return originator (ERO), transmitter, and/or intermediate service provider (ISP) and the amounts in",
    { x: 36, y: 442, size: 6.5, font: fontRegular, color: black },
  );
  page.drawText(
    "Part I above agree with the amounts on the corresponding return. To the best of my knowledge and belief, the return is true, correct, and complete.",
    { x: 36, y: 433, size: 6.5, font: fontRegular, color: black },
  );

  // Sign Here box
  page.drawLine({ start: { x: 36, y: 382 }, end: { x: 576, y: 382 }, thickness: 0.8, color: black });
  page.drawText("Sign", { x: 36, y: 370, size: 8, font: fontBold, color: black });
  page.drawText("Here", { x: 36, y: 361, size: 8, font: fontBold, color: black });
  page.drawLine({ start: { x: 90, y: 356 }, end: { x: 90, y: 382 }, thickness: 0.8, color: black });
  page.drawText("Taxpayer's signature", { x: 100, y: 359, size: 6.8, font: fontRegular, color: black });
  page.drawText("Date", { x: 400, y: 359, size: 6.8, font: fontRegular, color: black });
  page.drawLine({ start: { x: 36, y: 356 }, end: { x: 576, y: 356 }, thickness: 1, color: black });

  // Part III banner
  page.drawRectangle({ x: 36, y: 340, width: 46, height: 14, color: black });
  page.drawText("Part III", { x: 42, y: 343, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("Declaration of Electronic Return Originator (ERO) and Paid Preparer (see instructions)", {
    x: 90,
    y: 343,
    size: 9,
    font: fontBold,
    color: black,
  });
  page.drawLine({ start: { x: 36, y: 338 }, end: { x: 576, y: 338 }, thickness: 0.8, color: black });

  page.drawText(
    "I declare that I have reviewed the return indicated above and that the entries on Form 8453-EX are complete and correct to the best of my knowledge.",
    { x: 36, y: 326, size: 6.6, font: fontRegular, color: black },
  );

  // ERO's Use Only box
  page.drawLine({ start: { x: 36, y: 284 }, end: { x: 576, y: 284 }, thickness: 0.8, color: black });
  page.drawText("ERO's", { x: 36, y: 268, size: 8, font: fontBold, color: black });
  page.drawText("Use", { x: 36, y: 258, size: 8, font: fontBold, color: black });
  page.drawText("Only", { x: 36, y: 248, size: 8, font: fontBold, color: black });
  page.drawLine({ start: { x: 90, y: 222 }, end: { x: 90, y: 284 }, thickness: 0.7, color: black });
  page.drawLine({ start: { x: 90, y: 252 }, end: { x: 576, y: 252 }, thickness: 0.7, color: black });
  page.drawLine({ start: { x: 444, y: 222 }, end: { x: 444, y: 284 }, thickness: 0.7, color: black });

  page.drawText("Firm's name (or yours if self-employed),", {
    x: 94,
    y: 243,
    size: 6.5,
    font: fontRegular,
    color: black,
  });
  page.drawText("address, and ZIP code", { x: 94, y: 235, size: 6.5, font: fontRegular, color: black });
  page.drawText("IRS-HVUT E-File Services", { x: 200, y: 242, size: 7.5, font: fontBold, color: BRAND_BLUE });
  page.drawText("IRS-HVUT 2290 Electronic Filing Portal", {
    x: 200,
    y: 231,
    size: 7.5,
    font: fontBold,
    color: BRAND_BLUE,
  });

  page.drawText("EIN", { x: 448, y: 242, size: 7, font: fontRegular, color: black });
  page.drawText("00-0000000", { x: 472, y: 242, size: 7.5, font: fontBold, color: BRAND_BLUE });
  page.drawText("Phone no.", { x: 448, y: 231, size: 7, font: fontRegular, color: black });
  page.drawText("support@irs-hvut.com", { x: 486, y: 231, size: 7.5, font: fontBold, color: BRAND_BLUE });

  page.drawLine({ start: { x: 36, y: 222 }, end: { x: 576, y: 222 }, thickness: 0.8, color: black });
  page.drawText("Paid Preparer Use Only", { x: 36, y: 188, size: 8, font: fontBold, color: black });
  page.drawLine({ start: { x: 36, y: 150 }, end: { x: 576, y: 150 }, thickness: 1, color: black });

  // Footer
  page.drawText("For Privacy Act and Paperwork Reduction Act Notice, see instructions.", {
    x: 36,
    y: 138,
    size: 7.2,
    font: fontBold,
    color: black,
  });
  page.drawText("Cat. No. 49631B", { x: 350, y: 138, size: 7.2, font: fontRegular, color: black });
  page.drawText("Form 8453-EX (Rev. 12-2011)", {
    x: 472,
    y: 138,
    size: 7.5,
    font: fontBold,
    color: black,
  });
}

function formatDateMmDdYyyy(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function populateSchedule1Page(
  page: PDFPage,
  filing: ReturnFiling,
  business: BusinessEntity,
  linesSlice: ReturnFiling["lines"],
  totalReported: number,
  totalSuspended: number,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  includeWatermark: boolean,
) {
  const einDigits = business.ein.replace(/\D/g, "").padEnd(9, "0");
  const startYear = filing.taxYear.split("-")[0] || "2026";
  const yyyymm = `${startYear}${String(filing.firstUsedMonth).padStart(2, "0")}`;

  // Name
  page.drawText(business.legalName.toUpperCase(), {
    x: 40,
    y: 675,
    size: 9.5,
    font: fontBold,
    color: NAVY_INK,
  });

  // 9-box EIN (2 digits + 7 digits)
  drawCombChars(page, einDigits.slice(0, 2), 410, 680, 15.5, fontBold, 10);
  drawCombChars(page, einDigits.slice(2, 9), 446, 680, 15.3, fontBold, 10);

  // Address & Room/Suite
  page.drawText(business.addressLine1, {
    x: 40,
    y: 639,
    size: 9,
    font: fontRegular,
    color: NAVY_INK,
  });
  if (business.roomSuite) {
    page.drawText(business.roomSuite, {
      x: 514,
      y: 639,
      size: 9,
      font: fontRegular,
      color: NAVY_INK,
    });
  }

  // City, State, Country, ZIP, Month of First Use (YYYYMM)
  page.drawText(business.city, {
    x: 40,
    y: 603,
    size: 9,
    font: fontRegular,
    color: NAVY_INK,
  });
  page.drawText(business.state, {
    x: 162,
    y: 603,
    size: 9,
    font: fontRegular,
    color: NAVY_INK,
  });
  page.drawText(business.country || "US", {
    x: 263,
    y: 603,
    size: 9,
    font: fontRegular,
    color: NAVY_INK,
  });
  page.drawText(business.zip, {
    x: 386,
    y: 603,
    size: 9,
    font: fontRegular,
    color: NAVY_INK,
  });
  drawCombChars(page, yyyymm, 468, 603, 18, fontBold, 9.5);

  // Part I Summary: a, b, c
  const totalTaxable = Math.max(0, totalReported - totalSuspended);
  page.drawText(String(totalReported), {
    x: 548,
    y: 566,
    size: 9.5,
    font: fontBold,
    color: NAVY_INK,
  });
  page.drawText(String(totalSuspended), {
    x: 548,
    y: 554,
    size: 9.5,
    font: fontBold,
    color: NAVY_INK,
  });
  page.drawText(String(totalTaxable), {
    x: 548,
    y: 542,
    size: 9.5,
    font: fontBold,
    color: NAVY_INK,
  });

  // Part II Vehicles (24 rows, 17 VIN comb boxes + category)
  linesSlice.forEach((line, idx) => {
    const rowY = 502 - idx * 18;
    const vin = (line.vin || "").toUpperCase().slice(0, 17);
    drawCombChars(page, vin, 57, rowY, 16, fontBold, 9.5);

    const catText = line.weightCategory || "V";
    const catWidth = fontBold.widthOfTextAtSize(catText, 9.5);
    page.drawText(catText, {
      x: 498 + (77 - catWidth) / 2,
      y: rowY,
      size: 9.5,
      font: fontBold,
      color: NAVY_INK,
    });
  });

  // Official IRS e-file Watermark (vertical emblem + diagonal Received date matching SCHEDULE_1_FORMAT.pdf)
  if (includeWatermark) {
    const stampDate = formatDateMmDdYyyy(filing.acceptedAt);
    page.drawEllipse({
      x: 416,
      y: 286,
      xScale: 48,
      yScale: 185,
      color: rgb(0.78, 0.8, 0.84),
      opacity: 0.25,
    });
    page.drawText("IRS e-file", {
      x: 432,
      y: 165,
      size: 42,
      font: fontBold,
      color: rgb(0.55, 0.58, 0.64),
      rotate: degrees(90),
      opacity: 0.28,
    });
    page.drawText(`Received ${stampDate}`, {
      x: 332,
      y: 256,
      size: 21,
      font: fontRegular,
      color: rgb(0.32, 0.36, 0.44),
      rotate: degrees(34),
      opacity: 0.72,
    });
    page.drawText(
      `SIMULATED POC RECEIPT | SUBMISSION ID: ${filing.irsSubmissionId || "PENDING"}`,
      {
        x: 36,
        y: 16,
        size: 6.5,
        font: fontBold,
        color: rgb(0.45, 0.18, 0.18),
      },
    );
  } else {
    page.drawText("DRAFT PREVIEW - NOT YET TRANSMITTED TO IRS", {
      x: 110,
      y: 250,
      size: 20,
      font: fontBold,
      color: rgb(0.75, 0.25, 0.25),
      rotate: degrees(34),
      opacity: 0.35,
    });
  }
}

function populateForm2290Page1(
  page: PDFPage,
  filing: ReturnFiling,
  business: BusinessEntity,
  fontRegular: PDFFont,
  fontBold: PDFFont,
) {
  const einDigits = business.ein.replace(/\D/g, "").padEnd(9, "0");
  const startYear = filing.taxYear.split("-")[0] || "2026";
  const yyyymm = `${startYear}${String(filing.firstUsedMonth).padStart(2, "0")}`;

  // Business Header
  page.drawText(business.legalName.toUpperCase(), { x: 40, y: 675, size: 9.5, font: fontBold });
  drawCombChars(page, einDigits.slice(0, 2), 410, 680, 15.5, fontBold, 10);
  drawCombChars(page, einDigits.slice(2, 9), 446, 680, 15.3, fontBold, 10);

  page.drawText(business.addressLine1, { x: 40, y: 639, size: 9, font: fontRegular });
  if (business.roomSuite) {
    page.drawText(business.roomSuite, { x: 514, y: 639, size: 9, font: fontRegular });
  }
  page.drawText(business.city, { x: 40, y: 603, size: 9, font: fontRegular });
  page.drawText(business.state, { x: 192, y: 603, size: 9, font: fontRegular });
  page.drawText(business.country || "US", { x: 342, y: 603, size: 9, font: fontRegular });
  page.drawText(business.zip, { x: 493, y: 603, size: 9, font: fontRegular });

  // Return checkboxes
  if (filing.addressChange) {
    page.drawText("X", { x: 37.5, y: 577.5, size: 8.5, font: fontBold });
  }
  if (filing.formType === "2290_VIN_CORR") {
    page.drawText("X", { x: 325.5, y: 577.5, size: 8.5, font: fontBold });
  }
  if (filing.formType === "2290_AMEND") {
    page.drawText("X", { x: 37.5, y: 546.5, size: 8.5, font: fontBold });
  }
  if (filing.finalReturn) {
    page.drawText("X", { x: 325.5, y: 510.5, size: 8.5, font: fontBold });
  }

  // Part I: Figuring the Tax
  drawCombChars(page, yyyymm, 468, 434, 18, fontBold, 9.5);

  const line2Amt = filing.formType === "2290_AMEND" ? 0 : filing.totalTaxDue;
  const line3Amt = filing.formType === "2290_AMEND" ? filing.totalTaxDue : 0;
  const line4Amt = line2Amt + line3Amt;
  const line5Amt = filing.totalCredits;
  const line6Amt = filing.netTaxDue;

  const drawMoney = (val: number, y: number) => {
    const [d, c] = splitDollarsCents(val);
    const dw = fontBold.widthOfTextAtSize(d, 9);
    page.drawText(d, { x: 550 - dw, y, size: 9, font: fontBold });
    page.drawText(c, { x: 560, y, size: 9, font: fontBold });
  };

  drawMoney(line2Amt, 422);
  if (line3Amt > 0) drawMoney(line3Amt, 410);
  drawMoney(line4Amt, 398);
  if (line5Amt > 0) drawMoney(line5Amt, 386);
  drawMoney(line6Amt, 362);

  if (filing.taxPayment?.method === "EFTPS") {
    page.drawText("X", { x: 213.5, y: 362.5, size: 8.5, font: fontBold });
  } else if (filing.taxPayment?.method === "CARD") {
    page.drawText("X", { x: 321.5, y: 362.5, size: 8.5, font: fontBold });
  }

  // Part II: Statement in Support of Suspension
  const hasCommercialSuspended = filing.lines.some(
    (l) => l.weightCategory === "W" && !l.isAgricultural,
  );
  const hasAgSuspended = filing.lines.some(
    (l) => l.weightCategory === "W" && l.isAgricultural,
  );
  if (hasCommercialSuspended) {
    page.drawText("X", { x: 195.5, y: 325.5, size: 8.5, font: fontBold });
  }
  if (hasAgSuspended) {
    page.drawText("X", { x: 311.5, y: 325.5, size: 8.5, font: fontBold });
  }
  if (filing.priorYearSuspendedAllUnderLimit) {
    page.drawText("X", { x: 505.5, y: 278.5, size: 8.5, font: fontBold });
  }

  // Third Party Designee
  if (filing.thirdPartyAssigned && business.thirdPartyDesignee?.name) {
    page.drawText("X", { x: 419.5, y: 194.5, size: 8.5, font: fontBold });
    page.drawText(business.thirdPartyDesignee.name, { x: 128, y: 174, size: 9, font: fontRegular });
    page.drawText(business.thirdPartyDesignee.phone, { x: 320, y: 174, size: 9, font: fontRegular });
    page.drawText(business.thirdPartyDesignee.pin, { x: 508, y: 174, size: 9, font: fontBold });
  } else {
    page.drawText("X", { x: 548.5, y: 194.5, size: 8.5, font: fontBold });
  }

  // Sign Here
  const sigText = filing.pinSignature
    ? `/s/ ${business.signingAuthorityName} (PIN: ${filing.pinSignature})`
    : business.signingAuthorityName;
  page.drawText(sigText, { x: 215, y: 105, size: 8.5, font: fontBold });
  page.drawText(formatDateMmDdYyyy(filing.submittedAt), {
    x: 478,
    y: 105,
    size: 8.5,
    font: fontRegular,
  });
  page.drawText(`${business.signingAuthorityName}, ${business.signingAuthorityTitle}`, {
    x: 90,
    y: 80,
    size: 8.5,
    font: fontRegular,
  });
  page.drawText(business.phone, { x: 500, y: 80, size: 8.5, font: fontRegular });
}

function populateForm2290Page2(
  page: PDFPage,
  filing: ReturnFiling,
  fontRegular: PDFFont,
  fontBold: PDFFont,
) {
  const taxableLines = filing.lines.filter(
    (l) => l.lineType === "TAXABLE" && l.weightCategory !== "W",
  );
  const suspendedCount = filing.lines.filter(
    (l) => l.weightCategory === "W" || l.lineType === "SUSPENDED",
  ).length;

  let totalTaxableVehicles = 0;
  let totalTaxAmount = 0;

  const categoriesAtoV = WEIGHT_CATEGORIES.filter((w) => w.category !== "W");
  categoriesAtoV.forEach((catInfo, rowIndex) => {
    const cat = catInfo.category as WeightCategory;
    const catLines = taxableLines.filter((l) => l.weightCategory === cat);
    if (catLines.length === 0) return;

    const y = 615 - rowIndex * 12;
    const stdLines = catLines.filter((l) => !l.isLogging);
    const logLines = catLines.filter((l) => l.isLogging);

    if (filing.firstUsedMonth !== 7) {
      if (stdLines.length > 0) {
        const partial = calculateVehicleTax(cat, false, filing.firstUsedMonth);
        page.drawText(`$${partial.toFixed(2)}`, { x: 256, y, size: 7.5, font: fontRegular });
      }
      if (logLines.length > 0) {
        const partialLog = calculateVehicleTax(cat, true, filing.firstUsedMonth);
        page.drawText(`$${partialLog.toFixed(2)}`, { x: 320, y, size: 7.5, font: fontRegular });
      }
    }

    if (stdLines.length > 0) {
      page.drawText(String(stdLines.length), { x: 406, y, size: 8, font: fontBold });
    }
    if (logLines.length > 0) {
      page.drawText(String(logLines.length), { x: 464, y, size: 8, font: fontBold });
    }

    const rowTax = catLines.reduce((sum, l) => sum + l.computedTax, 0);
    totalTaxableVehicles += catLines.length;
    totalTaxAmount += rowTax;
    page.drawText(`$${rowTax.toFixed(2)}`, { x: 512, y, size: 8, font: fontBold });
  });

  // Totals row
  page.drawText(String(totalTaxableVehicles), { x: 432, y: 326, size: 8.5, font: fontBold });
  page.drawText(`$${totalTaxAmount.toFixed(2)}`, { x: 512, y: 326, size: 8.5, font: fontBold });

  // Category W Suspended vehicles row
  if (suspendedCount > 0) {
    page.drawText(String(suspendedCount), { x: 432, y: 296, size: 8.5, font: fontBold });
  }
}

function populate2290VPage(
  page: PDFPage,
  filing: ReturnFiling,
  business: BusinessEntity,
  fontRegular: PDFFont,
  fontBold: PDFFont,
) {
  const einDigits = business.ein.replace(/\D/g, "").padEnd(9, "0");
  const startYear = filing.taxYear.split("-")[0] || "2026";
  const yyyymm = `${startYear}${String(filing.firstUsedMonth).padStart(2, "0")}`;
  const [dollars, cents] = splitDollarsCents(filing.netTaxDue);

  // Box 1: EIN
  drawCombChars(page, einDigits.slice(0, 2), 50, 146, 14.5, fontBold, 9.5);
  drawCombChars(page, einDigits.slice(2, 9), 86, 146, 15.2, fontBold, 9.5);

  // Box 2: Payment amount
  const dw = fontBold.widthOfTextAtSize(dollars, 9.5);
  page.drawText(dollars, { x: 534 - dw, y: 147, size: 9.5, font: fontBold });
  page.drawText(cents, { x: 548, y: 147, size: 9.5, font: fontBold });

  // Box 3: YYYYMM
  drawCombChars(page, yyyymm, 36, 110, 28, fontBold, 9.5);

  // Box 4: Name & Address
  page.drawText(business.legalName.toUpperCase(), { x: 225, y: 122, size: 9, font: fontBold });
  page.drawText(business.addressLine1, { x: 225, y: 98, size: 8.5, font: fontRegular });
  if (business.roomSuite) {
    page.drawText(business.roomSuite, { x: 521, y: 98, size: 8.5, font: fontRegular });
  }
  page.drawText(business.city, { x: 225, y: 74, size: 8.5, font: fontRegular });
  page.drawText(business.state, { x: 327, y: 74, size: 8.5, font: fontRegular });
  page.drawText(business.country || "US", { x: 399, y: 74, size: 8.5, font: fontRegular });
  page.drawText(business.zip, { x: 493, y: 74, size: 8.5, font: fontRegular });
}

export class MockWatermarkedPdfAdapter implements ISchedule1Generator {
  async generateSchedule1Pdf(filing: ReturnFiling, business: BusinessEntity): Promise<Uint8Array> {
    const templateDoc = await loadTemplateDoc();
    const outDoc = await PDFDocument.create();
    const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

    const scheduleLines = filing.lines.filter(
      (l) => l.lineType !== "CREDIT" && l.lineType !== "CREDIT_LOW_MILEAGE" && l.lineType !== "CREDIT_OVERPAID",
    );
    const effectiveLines = scheduleLines.length > 0 ? scheduleLines : filing.lines;
    const perPage = 24;
    const totalPages = Math.max(1, Math.ceil(effectiveLines.length / perPage));
    const totalSuspended = effectiveLines.filter(
      (l) => l.weightCategory === "W" || l.lineType === "SUSPENDED",
    ).length;

    for (let i = 0; i < totalPages; i++) {
      // Index 4 in f2290_FORMAT.pdf is Schedule 1 (Rev. July 2026)
      const [copiedPage] = await outDoc.copyPages(templateDoc, [4]);
      outDoc.addPage(copiedPage);
      const slice = effectiveLines.slice(i * perPage, (i + 1) * perPage);
      populateSchedule1Page(
        copiedPage,
        filing,
        business,
        slice,
        effectiveLines.length,
        totalSuspended,
        fontRegular,
        fontBold,
        filing.status === "ACCEPTED",
      );
    }

    return outDoc.save();
  }

  async generateForm8849Schedule6Pdf(
    filing: ReturnFiling,
    business: BusinessEntity,
  ): Promise<Uint8Array> {
    const outDoc = await PDFDocument.create();
    const page = outDoc.addPage([612, 792]);
    const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

    // Header Banner
    page.drawRectangle({ x: 36, y: 722, width: 540, height: 42, color: rgb(0.06, 0.14, 0.52) });
    page.drawText("IRS FORM 8849 — SCHEDULE 6 (OTHER CLAIMS)", {
      x: 48,
      y: 744,
      size: 12,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText("Claim for Refund of Heavy Highway Vehicle Use Tax (HVUT / Form 2290)", {
      x: 48,
      y: 730,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.85, 0.9, 1),
    });

    // Business & Return Info
    let y = 696;
    page.drawText(`Taxpayer / Business Name: ${business.legalName.toUpperCase()}`, {
      x: 36,
      y,
      size: 9.5,
      font: fontBold,
    });
    page.drawText(`EIN: ${business.ein}`, { x: 420, y, size: 9.5, font: fontBold });
    y -= 14;
    page.drawText(
      `Address: ${business.addressLine1}, ${business.city}, ${business.state} ${business.zip}`,
      { x: 36, y, size: 8.5, font: fontRegular },
    );
    y -= 14;
    page.drawText(
      `Tax Period: ${filing.taxYear}   |   Return ID: ${filing.id}   |   Status: ${filing.status}`,
      { x: 36, y, size: 8.5, font: fontRegular },
    );
    if (filing.irsSubmissionId) {
      y -= 14;
      page.drawText(`IRS Submission ID: ${filing.irsSubmissionId}`, {
        x: 36,
        y,
        size: 8.5,
        font: fontBold,
        color: NAVY_INK,
      });
    }

    // Table Header
    y -= 26;
    page.drawRectangle({ x: 36, y: y - 4, width: 540, height: 18, color: rgb(0.92, 0.94, 0.98) });
    page.drawText("VIN (17-Char)", { x: 42, y, size: 8.5, font: fontBold });
    page.drawText("Cat", { x: 185, y, size: 8.5, font: fontBold });
    page.drawText("Reason", { x: 220, y, size: 8.5, font: fontBold });
    page.drawText("Sale / Disp. Date", { x: 345, y, size: 8.5, font: fontBold });
    page.drawText("Claimed Credit", { x: 485, y, size: 8.5, font: fontBold });

    y -= 18;
    const creditLines = filing.lines.filter(
      (l) =>
        l.lineType === "CREDIT" ||
        l.lineType === "CREDIT_LOW_MILEAGE" ||
        l.lineType === "CREDIT_OVERPAID",
    );
    const rows = creditLines.length > 0 ? creditLines : filing.lines;

    for (const line of rows) {
      if (y < 120) break;
      page.drawText(line.vin || "—", { x: 42, y, size: 8.5, font: fontRegular });
      page.drawText(line.weightCategory || "V", { x: 188, y, size: 8.5, font: fontRegular });
      page.drawText(line.dispositionReason || line.lineType, {
        x: 220,
        y,
        size: 8.5,
        font: fontRegular,
      });
      page.drawText(line.dispositionDate || "—", { x: 345, y, size: 8.5, font: fontRegular });
      page.drawText(`$${line.computedTax.toFixed(2)}`, {
        x: 495,
        y,
        size: 8.5,
        font: fontBold,
      });
      page.drawLine({
        start: { x: 36, y: y - 5 },
        end: { x: 576, y: y - 5 },
        thickness: 0.5,
        color: rgb(0.85, 0.85, 0.85),
      });
      y -= 18;
    }

    // Total Refund Claimed
    y -= 12;
    page.drawRectangle({ x: 330, y: y - 8, width: 246, height: 24, color: rgb(0.95, 0.97, 1) });
    page.drawText("Total Refund Claimed (Schedule 6):", {
      x: 340,
      y,
      size: 9,
      font: fontBold,
    });
    page.drawText(`$${filing.totalCredits.toFixed(2)}`, {
      x: 505,
      y,
      size: 10,
      font: fontBold,
      color: NAVY_INK,
    });

    // Signing Declaration
    y -= 42;
    page.drawText(
      `Signing Authority: ${business.signingAuthorityName} (${business.signingAuthorityTitle})   |   Phone: ${business.phone}`,
      { x: 36, y, size: 8.5, font: fontRegular },
    );
    y -= 14;
    page.drawText(
      `PIN Signature: ${filing.pinSignature || "12345"}   |   Date: ${formatDateMmDdYyyy(filing.submittedAt || filing.createdAt)}`,
      { x: 36, y, size: 8.5, font: fontRegular },
    );

    return outDoc.save();
  }

  async generateForm2290Pdf(filing: ReturnFiling, business: BusinessEntity): Promise<Uint8Array> {
    if (filing.formType === "8849_SCH6") {
      return this.generateForm8849Schedule6Pdf(filing, business);
    }
    const templateDoc = await loadTemplateDoc();
    const outDoc = await PDFDocument.create();
    const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

    // Page 1: IRS-HVUT Cover / Greetings Page (with official IRS-HVUT logo)
    buildCoverGreetingsPage(outDoc, filing, business, fontRegular, fontBold);

    // Page 2 & 3: Form 2290 Page 1 (idx 2) and Page 2 (idx 3)
    const [p1, p2] = await outDoc.copyPages(templateDoc, [2, 3]);
    outDoc.addPage(p1);
    outDoc.addPage(p2);
    populateForm2290Page1(p1, filing, business, fontRegular, fontBold);
    populateForm2290Page2(p2, filing, fontRegular, fontBold);

    // Page 4 & 5: Schedule 1 (idx 4) — both copies per IRS Form 2290 instructions
    const scheduleLines = filing.lines.filter(
      (l) => l.lineType !== "CREDIT" && l.lineType !== "CREDIT_LOW_MILEAGE" && l.lineType !== "CREDIT_OVERPAID",
    );
    const effectiveLines = scheduleLines.length > 0 ? scheduleLines : filing.lines;
    const perPage = 24;
    const totalPages = Math.max(1, Math.ceil(effectiveLines.length / perPage));
    const totalSuspended = effectiveLines.filter(
      (l) => l.weightCategory === "W" || l.lineType === "SUSPENDED",
    ).length;

    for (let copy = 0; copy < 2; copy++) {
      for (let i = 0; i < totalPages; i++) {
        const [schPage] = await outDoc.copyPages(templateDoc, [4]);
        outDoc.addPage(schPage);
        populateSchedule1Page(
          schPage,
          filing,
          business,
          effectiveLines.slice(i * perPage, (i + 1) * perPage),
          effectiveLines.length,
          totalSuspended,
          fontRegular,
          fontBold,
          filing.status === "ACCEPTED",
        );
      }
    }

    // Page 6: STOP Page
    buildStopPage(outDoc, fontRegular, fontBold);

    // Page 7: Form 8453-EX (Excise Tax Declaration for an IRS e-file Return)
    buildForm8453ExPage(outDoc, filing, business, fontRegular, fontBold);

    return outDoc.save();
  }

  async generate2290VPdf(filing: ReturnFiling, business: BusinessEntity): Promise<Uint8Array> {
    const templateDoc = await loadTemplateDoc();
    const outDoc = await PDFDocument.create();
    const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

    const [voucherPage] = await outDoc.copyPages(templateDoc, [9]);
    outDoc.addPage(voucherPage);
    populate2290VPage(voucherPage, filing, business, fontRegular, fontBold);

    return outDoc.save();
  }
}
