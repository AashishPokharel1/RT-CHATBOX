const nodemailer = require("nodemailer");

const createMailTransporter = () => {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.Email_Pass,
    },
  });

  return transporter;
};

module.exports = { createMailTransporter };
