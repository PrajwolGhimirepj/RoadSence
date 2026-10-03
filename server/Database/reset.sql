-- Explicit development reset: discard data in the named RoadSence tables. No migration.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DROP TABLE IF EXISTS dbo.Report_Submissions;
DROP TABLE IF EXISTS dbo.Admin;
DROP TABLE IF EXISTS dbo.Personnel;
DROP TABLE IF EXISTS dbo.Signup_Challenges;
DROP TABLE IF EXISTS dbo.Reports;
DROP TABLE IF EXISTS dbo.Users;
DROP TABLE IF EXISTS dbo.[User];
COMMIT TRANSACTION;
