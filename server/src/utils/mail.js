import Mailgen from "mailgen";
import { Resend } from "resend";

const sendEmail = async (options) => {
  const mailGenerator = new Mailgen({
    theme: "default",
    product: {
      name: "Kompile",
      link: process.env.CLIENT_URL || "http://localhost:5173",
    },
  });

  const emailBody = mailGenerator.generatePlaintext(options.mailgenContent);
  const emailHtml = mailGenerator.generate(options.mailgenContent);

  const resend = new Resend(process.env.RESEND_API_KEY);

  try {
    const { data, error } = await resend.emails.send({
      from: process.env.MAIL_FROM || "Kompile <onboarding@resend.dev>",
      to: options.email,
      subject: options.subject,
      html: emailHtml,
      text: emailBody,
    });

    if (error) {
      console.error("Resend email error:", error);
      throw new Error(error.message || "Failed to send email via Resend");
    }

    console.log(`Email sent to ${options.email} via Resend [Id: ${data?.id}]`);
    return data;
  } catch (error) {
    console.error("Email service failed:", error.message);
    throw error;
  }
};

const emailVerificationMailgenContent = (username, verficationUrl) => {
  return {
    body: {
      name: username,
      intro: "Welcome to Kompile! Confirm this is your email to finish signing up.",
      action: {
        instructions: "Click the button to confirm your account. The link works for 20 minutes.",
        button: {
          color: "#22BC66",
          text: "Confirm your account",
          link: verficationUrl,
        },
      },
      outro: "Didn't sign up for Kompile? Don't click the button, and ignore this email.",
    },
  };
};

const forgotPasswordMailgenContent = (username, verficationUrl) => {
  return {
    body: {
      name: username,
      intro: "We got a request to reset the password of your account",
      action: {
        instructions:
          "To reset your password click on the following button or link",

        button: {
          color: "#22BC66",
          text: "Reset password",
          link: verficationUrl,
        },
      },
      outro: "Didn't ask for this? Ignore this email and your password stays the same.",
    },
  };
};

export {
  emailVerificationMailgenContent,
  forgotPasswordMailgenContent,
  sendEmail,
};
