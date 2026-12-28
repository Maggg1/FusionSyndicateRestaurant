// Every page of the site. Netlify serves public/ first and sends the rest here.
import { handle } from '../../src/app.mjs';

export default handle;
export const config = { path: '/*', preferStatic: true };
