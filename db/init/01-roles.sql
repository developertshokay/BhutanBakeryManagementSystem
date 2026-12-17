-- Runs once, when the local Docker database is first created.
-- The application connects as `bakery_app`: NOT a superuser, NOT the table owner,
-- and without BYPASSRLS, so PostgreSQL Row-Level Security always applies to it.
CREATE ROLE bakery_app LOGIN PASSWORD 'bakery_app' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT CONNECT ON DATABASE bakery TO bakery_app;

-- Separate database for the automated test suite.
CREATE DATABASE bakery_test;
GRANT CONNECT ON DATABASE bakery_test TO bakery_app;
