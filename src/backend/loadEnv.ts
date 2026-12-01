import dotenv from 'dotenv';
import path from 'node:path';

// Load local .env and .env.local relative to project root before any other backend module evaluates
const PROJECT_ROOT = path.resolve(import.meta.dirname, '..', '..');
dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
dotenv.config({ path: path.join(PROJECT_ROOT, '.env.local'), override: false });
