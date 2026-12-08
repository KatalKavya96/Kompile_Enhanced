import { Router } from "express";
import {
  getAllCompanies,
  getCompanyQuestions,
  getCompanyTopics,
  toggleCompanyQuestionProgress,
} from "../controllers/company.controller.js";
import { validate } from "../middlewares/validator.middleware.js";
import {
  companyIdValidator,
  getCompanyQuestionsValidator,
  toggleCompanyQuestionValidator,
} from "../validators/index.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";

let router = Router();

router.route("/").get(verifyJWT, requireOnboarding, getAllCompanies);

router
  .route("/:companyId/questions")
  .get(
    verifyJWT,
    requireOnboarding,
    getCompanyQuestionsValidator(),
    validate,
    getCompanyQuestions,
  );

router
  .route("/:companyId/topics")
  .get(verifyJWT, requireOnboarding, companyIdValidator(), validate, getCompanyTopics);

router
  .route("/:companyId/questions/:questionId/toggle")
  .post(
    verifyJWT,
    requireOnboarding,
    toggleCompanyQuestionValidator(),
    validate,
    toggleCompanyQuestionProgress,
  );

export default router;
