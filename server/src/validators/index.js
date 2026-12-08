import { body, query } from "express-validator";
import { param } from "express-validator";

const userRegisterValidator = () => {
  return [
    body("email")
      .trim()
      .notEmpty()
      .withMessage("email is required")
      .isEmail()
      .withMessage("Email is invalid"),
    body("username")
      .trim()
      .notEmpty()
      .withMessage("username is required")
      .isLength({ min: 3 })
      .withMessage("Username must be at least 3 characters long"),
    body("password")
      .notEmpty()
      .withMessage("Password is required")
      .isLength({ min: 8, max: 128 })
      .withMessage("Password must be 8 to 128 characters"),
    body("confirmPassword")
      .trim()
      .notEmpty()
      .withMessage("Confirm password is required"),
    body("fullName").optional().trim(),
  ];
};

const userLoginValidator = () => {
  return [
    body("email").optional().isEmail().withMessage("Invalid Email"),
    body("password").notEmpty().withMessage("password is required"),
  ];
};

const userChangeCurrentPasswordValidator = () => {
  return [
    body("oldPassword").notEmpty().withMessage("Old password is required"),
    body("newPassword").notEmpty().withMessage("New password is required"),
  ];
};

const userForgotPasswordValidator = () => {
  return [
    body("email")
      .notEmpty()
      .withMessage("Email is required")
      .isEmail()
      .withMessage("Email is invalid"),
  ];
};

const userResetForgotPasswordValidator = () => {
  return [body("newPassword").notEmpty().withMessage("Password is required")];
};

const userUpdateBasicInfoValidator = () => {
  return [
    body("firstName").optional({ checkFalsy: true }).isString().withMessage("firstName must be text").bail().trim().isLength({ max: 100 }),
    body("lastName").optional({ checkFalsy: true }).isString().withMessage("lastName must be text").bail().trim().isLength({ max: 100 }),
    body("bio")
      .optional({ checkFalsy: true })
      .isString()
      .withMessage("bio must be text")
      .bail()
      .trim()
      .isLength({ max: 200 })
      .withMessage("Bio cannot exceed 200 characters"),
    body("country").optional({ checkFalsy: true }).isString().withMessage("country must be text").bail().trim().isLength({ max: 100 }),
    body("college").optional({ checkFalsy: true }).isString().withMessage("college must be text").bail().trim().isLength({ max: 100 }),
    body("degree").optional({ checkFalsy: true }).isString().withMessage("degree must be text").bail().trim().isLength({ max: 100 }),
    body("branch").optional({ checkFalsy: true }).isString().withMessage("branch must be text").bail().trim().isLength({ max: 100 }),
    body("graduationYear")
      .optional({ checkFalsy: true })
      .custom((val) => {
        if (val === "" || val === null || val === undefined) return true;
        const num = Number(val);
        if (isNaN(num) || num < 2000 || num > 2040) {
          throw new Error("Invalid graduation year");
        }
        return true;
      }),
  ];
};

const sheetIdParamValidator = () => [
  param("slug").notEmpty().withMessage("Sheet slug is required"),
];

const questionProgressValidator = () => [
  param("sheetId").isMongoId().withMessage("Invalid sheet ID"),
  param("questionId").isMongoId().withMessage("Invalid question ID"),
];

const createRoomValidator = () => {
  return [
    body("name").notEmpty().withMessage("Room name is required"),
    body("maxMembers")
      .optional()
      .isInt({ min: 2, max: 10 })
      .withMessage("maxMembers must be between 2 and 10"),
  ];
};

const joinRoomValidator = () => {
  return [
    body("inviteCode").trim().notEmpty().withMessage("Invite code is required"),
  ];
};

const roomIdValidator = () => {
  return [param("roomId").isMongoId().withMessage("Invalid room ID")];
};

const leaderboardQueryValidator = () => {
  return [
    query("metric")
      .optional()
      .isIn(["totalQuestions", "leetcodeRating", "codeforcesRating"])
      .withMessage(
        "metric must be one of: totalQuestions, leetcodeRating, codeforcesRating",
      ),
    query("page")
      .optional()
      .isInt({ min: 1 })
      .withMessage("page must be a positive integer"),
    query("limit")
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage("limit must be between 1 and 100"),
  ];
};
const roomLeaderboardValidator = () => {
  return [
    param("roomId").isMongoId().withMessage("Invalid room ID"),
    query("metric")
      .optional()
      .isIn(["totalQuestions", "leetcodeRating", "codeforcesRating", "contestPoints"])
      .withMessage(
        "metric must be one of: totalQuestions, leetcodeRating, codeforcesRating, contestPoints",
      ),
  ];
};

const createMissionValidator = () => {
  return [
    body("title").trim().notEmpty().withMessage("Title is required"),
    body("priority")
      .optional()
      .isIn(["High Priority", "Medium", "Low"])
      .withMessage("Priority must be High Priority, Medium, or Low"),
    body("tags").optional().isArray().withMessage("Tags must be an array"),
  ];
};

const missionIdValidator = () => {
  return [param("missionId").isMongoId().withMessage("Invalid mission ID")];
};

export const companyIdValidator = () => {
  return [param("companyId").isMongoId().withMessage("Invalid company ID")];
};

export const getCompanyQuestionsValidator = () => {
  return [
    param("companyId").isMongoId().withMessage("Invalid company ID"),
    query("difficulty")
      .optional()
      .isIn(["Easy", "Medium", "Hard"])
      .withMessage("difficulty must be Easy, Medium, or Hard"),
    query("sortBy")
      .optional()
      .isIn(["frequency", "acceptanceRate"])
      .withMessage("sortBy must be frequency or acceptanceRate"),
    query("page")
      .optional()
      .isInt({ min: 1 })
      .withMessage("page must be a positive integer"),
    query("limit")
      .optional()
      .isInt({ min: 1, max: 200 })
      .withMessage("limit must be between 1 and 200"),
  ];
};

export const toggleCompanyQuestionValidator = () => {
  return [
    param("companyId").isMongoId().withMessage("Invalid company ID"),
    param("questionId").isMongoId().withMessage("Invalid question ID"),
  ];
};

export {
  userRegisterValidator,
  userLoginValidator,
  userChangeCurrentPasswordValidator,
  userForgotPasswordValidator,
  userResetForgotPasswordValidator,
  userUpdateBasicInfoValidator,
  sheetIdParamValidator,
  questionProgressValidator,
  createRoomValidator,
  joinRoomValidator,
  roomIdValidator,
  leaderboardQueryValidator,
  roomLeaderboardValidator,
  createMissionValidator,
  missionIdValidator,
};
