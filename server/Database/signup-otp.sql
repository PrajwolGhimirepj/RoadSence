-- Creates the signup challenge table and indexes used for code expiry, request limits and verification attempts.
IF OBJECT_ID(N'dbo.Signup_Challenges', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Signup_Challenges (
    Challenge_ID UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
    Email VARCHAR(254) NOT NULL,
    Request_IP VARCHAR(64) NOT NULL,
    Code_Hash CHAR(64) NULL,
    Created_At DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    Expires_At DATETIME2 NOT NULL,
    Attempts INT NOT NULL DEFAULT 0,
    Active BIT NOT NULL DEFAULT 0
  );
  CREATE INDEX IX_Signup_Challenges_Email ON dbo.Signup_Challenges(Email, Created_At);
  CREATE INDEX IX_Signup_Challenges_IP ON dbo.Signup_Challenges(Request_IP, Created_At);
END;
