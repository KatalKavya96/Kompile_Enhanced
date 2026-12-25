import { body, query } from "express-validator";
import { param } from "express-validator";

const emailField = () =>
  body("email")
    .isString()
    .withMessage("Email is required")
    .bail()
    .trim()
    .isEmail()
    .withMessage("Email is invalid")
    .toLowerCase();

const newPasswordField = (name) =>
  body(name)
    .isString()
    .withMessage("Password is required")
    .bail()
    .isLength({ min: 8, max: 128 })
    .withMessage("Password must be 8 to 128 characters");

const userRegisterValidator = () => {
  return [
    emailField(),
    // Usernames appear in links such as /profile/:username.
    body("username")
      .isString()
      .withMessage("Username is required")
      .bail()
      .trim()
      .matches(/^[A-Za-z0-9_-]{3,30}$/)
      .withMessage("Username must be 3 to 30 letters, numbers, - or _"),
    newPasswordField("password"),
    body("confirmPassword").notEmpty().withMessage("Confirm password is required"),
  ];
};

const userLoginValidator = () => {
  return [
    emailField(),
    body("password", "Password is required").isString().notEmpty(),
  ];
};

const userChangeCurrentPasswordValidator = () => {
  return [
    body("oldPassword", "Old password is required").isString().notEmpty(),
    newPasswordField("newPassword"),
  ];
};

const userForgotPasswordValidator = () => [emailField()];

const userResetForgotPasswordValidator = () => [newPasswordField("newPassword")];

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
    body("name")
      .isString()
      .withMessage("Room name is required")
      .bail()
      .trim()
      .isLength({ min: 1, max: 60 })
      .withMessage("Room name must be 1 to 60 characters"),
    body("maxMembers")
      .optional()
      .isInt({ min: 2, max: 10 })
      .withMessage("maxMembers must be between 2 and 10"),
  ];
};

const joinRoomValidator = () => {
  return [
    body("inviteCode", "Invite code is required").isString().bail().trim().notEmpty(),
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

export const companyIdValidator = () => {
  return [param("companyId").isMongoId().withMessage("Invalid company ID")];
};

export const getCompanyQuestionsValidator = () => {
  return [
    param("companyId").isMongoId().withMessage("Invalid company ID"),
    query(["search", "topics"])
      .optional()
      .isString()
      .isLength({ max: 1000 })
      .withMessage("search and topics must be text"),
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
};
