import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { recordAudit } from "../utils/audit.js";
import { batchReport, studentReport } from "../services/batchReport.service.js";
import { reportPdf } from "../services/reportPdf.js";
import { reportSheet } from "../services/reportSheet.js";
import { indiaDay } from "../services/reportText.js";

async function sendFile({ req, res, file, format, covers }) {
  await recordAudit({ req, action: "report.export", targetType: "report", after: { format, covers: covers.detail || covers.title } });
  res.attachment(`lcc-dsa-report-${covers.file}-${indiaDay(new Date())}.${format}`).send(file);
}

export const getReport = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, await batchReport(req.query), "Batch report"));
});

export const downloadReportPdf = asyncHandler(async (req, res) => {
  const report = await batchReport(req.query);
  await sendFile({ req, res, file: await reportPdf(report), format: "pdf", covers: report.covers });
});

export const downloadReportSheet = asyncHandler(async (req, res) => {
  const data = await studentReport(req.query);
  await sendFile({ req, res, file: await reportSheet(data), format: "xlsx", covers: data.report.covers });
});
