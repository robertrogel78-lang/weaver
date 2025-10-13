const nodemailer = require('nodemailer');
const { nanoid } = require('nanoid');
const { dbHelpers } = require('./database');

// Email configuration
const EMAIL_CONFIG = {
  service: process.env.EMAIL_SERVICE || 'gmail',
  auth: {
    user: process.env.EMAIL_USER || 'your-email@gmail.com',
    pass: process.env.EMAIL_PASS || 'your-app-password'
  }
};

const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@weaver2.com';
const FROM_NAME = process.env.FROM_NAME || 'Weaver2 Team';
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

// Create transporter
const transporter = nodemailer.createTransport(EMAIL_CONFIG);

// Email templates
const EMAIL_TEMPLATES = {
  verification: (user, verificationLink) => ({
    subject: 'Verify Your Weaver2 Account',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #0f172a; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0;">WEAVE/</h1>
        </div>
        <div style="padding: 30px 20px;">
          <h2 style="color: #111827;">Welcome to Weaver2!</h2>
          <p>Dear ${user.name},</p>
          <p>Thank you for registering with Weaver2. To complete your account setup, please verify your email address by clicking the button below:</p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${verificationLink}" 
               style="background: #0f172a; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; display: inline-block; font-weight: bold;">
              Verify Email Address
            </a>
          </div>
          
          <p>This verification link will expire in 24 hours.</p>
          <p>If you didn't create this account, please ignore this email.</p>
          
          <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;">
          <p style="color: #6b7280; font-size: 14px;">
            Best regards,<br>
            The Weaver2 Team
          </p>
        </div>
      </div>
    `,
    text: `
      Welcome to Weaver2!
      
      Dear ${user.name},
      
      Thank you for registering with Weaver2. To complete your account setup, please verify your email address by visiting the following link:
      
      ${verificationLink}
      
      This verification link will expire in 24 hours.
      
      If you didn't create this account, please ignore this email.
      
      Best regards,
      The Weaver2 Team
    `
  }),

  approval: (user) => ({
    subject: 'Your Weaver2 Account Has Been Approved',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #0f172a; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0;">WEAVE/</h1>
        </div>
        <div style="padding: 30px 20px;">
          <h2 style="color: #111827;">Account Approved!</h2>
          <p>Dear ${user.name},</p>
          <p>Great news! Your ${user.role} account has been approved and is now active.</p>
          
          <div style="background: #f0fdf4; border: 1px solid #10b981; border-radius: 8px; padding: 20px; margin: 20px 0;">
            <h3 style="color: #065f46; margin: 0 0 10px 0;">You can now:</h3>
            <ul style="color: #065f46; margin: 0;">
              ${getRoleFeatures(user.role)}
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${BASE_URL}" 
               style="background: #10b981; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; display: inline-block; font-weight: bold;">
              Login to Your Account
            </a>
          </div>
          
          <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;">
          <p style="color: #6b7280; font-size: 14px;">
            Best regards,<br>
            The Weaver2 Team
          </p>
        </div>
      </div>
    `,
    text: `
      Account Approved!
      
      Dear ${user.name},
      
      Great news! Your ${user.role} account has been approved and is now active.
      
      You can now:
      ${getRoleFeaturesText(user.role)}
      
      Login to your account at: ${BASE_URL}
      
      Best regards,
      The Weaver2 Team
    `
  }),

  rejection: (user) => ({
    subject: 'Weaver2 Account Application Update',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #0f172a; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0;">WEAVE/</h1>
        </div>
        <div style="padding: 30px 20px;">
          <h2 style="color: #111827;">Account Application Update</h2>
          <p>Dear ${user.name},</p>
          <p>Thank you for your interest in joining Weaver2 as a ${user.role}.</p>
          <p>After careful review, we're unable to approve your account at this time. This could be due to various factors including incomplete information or current capacity limitations.</p>
          
          <div style="background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 20px; margin: 20px 0;">
            <h3 style="color: #92400e; margin: 0 0 10px 0;">What you can do:</h3>
            <ul style="color: #92400e; margin: 0;">
              <li>Contact our support team for more information</li>
              <li>Reapply in the future with updated information</li>
              <li>Consider registering as a Customer to browse our products</li>
            </ul>
          </div>
          
          <p>We appreciate your understanding and hope to welcome you to our community in the future.</p>
          
          <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;">
          <p style="color: #6b7280; font-size: 14px;">
            Best regards,<br>
            The Weaver2 Team
          </p>
        </div>
      </div>
    `,
    text: `
      Account Application Update
      
      Dear ${user.name},
      
      Thank you for your interest in joining Weaver2 as a ${user.role}.
      
      After careful review, we're unable to approve your account at this time. This could be due to various factors including incomplete information or current capacity limitations.
      
      What you can do:
      - Contact our support team for more information
      - Reapply in the future with updated information
      - Consider registering as a Customer to browse our products
      
      We appreciate your understanding and hope to welcome you to our community in the future.
      
      Best regards,
      The Weaver2 Team
    `
  })
};

// Helper functions
function getRoleFeatures(role) {
  const features = {
    'Customer': [
      '<li>Browse and purchase authentic Cordillera weaving products</li>',
      '<li>Support fundraising campaigns</li>',
      '<li>Track your orders</li>',
      '<li>Read community stories</li>'
    ],
    'Weaver': [
      '<li>Upload and sell your weaving products</li>',
      '<li>Share stories about your craft</li>',
      '<li>Manage your product inventory</li>',
      '<li>Connect with customers</li>'
    ],
    'NGO': [
      '<li>Launch fundraising campaigns</li>',
      '<li>Share community stories</li>',
      '<li>Support indigenous weavers</li>',
      '<li>Manage campaign progress</li>'
    ]
  };
  return features[role]?.join('') || '<li>Access all platform features</li>';
}

function getRoleFeaturesText(role) {
  const features = {
    'Customer': '- Browse and purchase authentic Cordillera weaving products\n- Support fundraising campaigns\n- Track your orders\n- Read community stories',
    'Weaver': '- Upload and sell your weaving products\n- Share stories about your craft\n- Manage your product inventory\n- Connect with customers',
    'NGO': '- Launch fundraising campaigns\n- Share community stories\n- Support indigenous weavers\n- Manage campaign progress'
  };
  return features[role] || '- Access all platform features';
}

// Email service functions
const emailService = {
  // Send verification email
  async sendVerificationEmail(user) {
    try {
      // Create verification token
      const token = nanoid(32);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
      
      // Save verification record
      await dbHelpers.createEmailVerification({
        id: nanoid(),
        user_id: user.id,
        email: user.email,
        token: token,
        expires_at: expiresAt.toISOString()
      });
      
      // Create verification link
      const verificationLink = `${BASE_URL}/verify-email/${token}`;
      
      // Check if email is configured
      if (!EMAIL_CONFIG.auth.user || EMAIL_CONFIG.auth.user === 'your-email@gmail.com') {
        console.log(`\n📧 EMAIL VERIFICATION LINK FOR ${user.email}:`);
        console.log(`🔗 ${verificationLink}`);
        console.log(`⏰ This link expires in 24 hours\n`);
        return; // Don't try to send email
      }
      
      // Get email template
      const template = EMAIL_TEMPLATES.verification(user, verificationLink);
      
      // Send email
      const mailOptions = {
        from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
        to: user.email,
        subject: template.subject,
        html: template.html,
        text: template.text
      };
      
      await transporter.sendMail(mailOptions);
      console.log(`Verification email sent to ${user.email}`);
      
    } catch (error) {
      console.error('Error sending verification email:', error);
      // Don't throw error, just log it
      console.log(`\n📧 EMAIL VERIFICATION LINK FOR ${user.email}:`);
      console.log(`🔗 ${BASE_URL}/verify-email/${token}`);
      console.log(`⏰ This link expires in 24 hours\n`);
    }
  },

  // Send approval email
  async sendApprovalEmail(userId) {
    try {
      const user = await dbHelpers.findUserById(userId);
      if (!user) throw new Error('User not found');
      
      // Check if email is configured
      if (!EMAIL_CONFIG.auth.user || EMAIL_CONFIG.auth.user === 'your-email@gmail.com') {
        console.log(`\n📧 ACCOUNT APPROVED FOR ${user.email}`);
        console.log(`✅ Your ${user.role} account has been approved!`);
        console.log(`🔗 Login at: ${BASE_URL}\n`);
        return;
      }
      
      const template = EMAIL_TEMPLATES.approval(user);
      
      const mailOptions = {
        from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
        to: user.email,
        subject: template.subject,
        html: template.html,
        text: template.text
      };
      
      await transporter.sendMail(mailOptions);
      console.log(`Approval email sent to ${user.email}`);
      
    } catch (error) {
      console.error('Error sending approval email:', error);
      console.log(`\n📧 ACCOUNT APPROVED FOR ${user.email}`);
      console.log(`✅ Your ${user.role} account has been approved!`);
      console.log(`🔗 Login at: ${BASE_URL}\n`);
    }
  },

  // Send rejection email
  async sendRejectionEmail(userId) {
    try {
      const user = await dbHelpers.findUserById(userId);
      if (!user) throw new Error('User not found');
      
      // Check if email is configured
      if (!EMAIL_CONFIG.auth.user || EMAIL_CONFIG.auth.user === 'your-email@gmail.com') {
        console.log(`\n📧 ACCOUNT REJECTED FOR ${user.email}`);
        console.log(`❌ Your ${user.role} account application was not approved.`);
        console.log(`📞 Please contact support for more information.\n`);
        return;
      }
      
      const template = EMAIL_TEMPLATES.rejection(user);
      
      const mailOptions = {
        from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
        to: user.email,
        subject: template.subject,
        html: template.html,
        text: template.text
      };
      
      await transporter.sendMail(mailOptions);
      console.log(`Rejection email sent to ${user.email}`);
      
    } catch (error) {
      console.error('Error sending rejection email:', error);
      console.log(`\n📧 ACCOUNT REJECTED FOR ${user.email}`);
      console.log(`❌ Your ${user.role} account application was not approved.`);
      console.log(`📞 Please contact support for more information.\n`);
    }
  },

  // Test email configuration
  async testConnection() {
    try {
      await transporter.verify();
      console.log('Email service connection verified');
      return true;
    } catch (error) {
      console.error('Email service connection failed:', error);
      return false;
    }
  }
};

module.exports = emailService;
