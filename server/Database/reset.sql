-- Explicit development reset: discard only the named RoadSense application tables.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DROP TABLE IF EXISTS dbo.Report_Actions;
DROP TABLE IF EXISTS dbo.Report_Conditions;
DROP TABLE IF EXISTS dbo.Report_Submissions;
DROP TABLE IF EXISTS dbo.Reports;
DROP TABLE IF EXISTS dbo.Signup_Challenges;
DROP TABLE IF EXISTS dbo.Admin;
DROP TABLE IF EXISTS dbo.Personnel;
DROP TABLE IF EXISTS dbo.Users;
DROP TABLE IF EXISTS dbo.[User];
COMMIT TRANSACTION;
