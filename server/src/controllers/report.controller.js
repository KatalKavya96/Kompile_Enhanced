import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { recordAudit } from "../utils/audit.js";
import { batchReport, studentReport } from "../services/batchReport.service.js";
import { reportPdf } from "../services/reportPdf.js";
import { reportSheet } from "../services/reportSheet.js";
import { indiaDay } from "../services/reportText.js";

async function sendFile({ req, res, file, format }) {
  await recordAudit({ req, action: "report.export", targetType: "report", after: { format } });
  res.attachment(`lcc-dsa-report-${indiaDay(new Date())}.${format}`).send(file);
}

export const getReport = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, await batchReport(), "Batch report"));
});

export const downloadReportPdf = asyncHandler(async (req, res) => {
  await sendFile({ req, res, file: await reportPdf(await batchReport()), format: "pdf" });
});

export const downloadReportSheet = asyncHandler(async (req, res) => {
  await sendFile({ req, res, file: await reportSheet(await studentReport()), format: "xlsx" });
});
