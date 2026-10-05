import express from 'express';
import dotenv from "dotenv";

dotenv.config();


const app = express();
import configRoutesFunction from './src/routes.js';

configRoutesFunction(app);

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`Routes running on http://localhost:${port}`);
});