import express from 'express';

const app = express();
import configRoutesFunction from './routes.js';

configRoutesFunction(app);

app.listen(3000, () => {
  console.log('Routes running on http://localhost:3000');
});