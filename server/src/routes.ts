import express, { Application, Router, Request, Response } from "express";

const router = Router();

router.get("/api/spotify/login", async (req: Request, res: Response) => {
  return res.status(200).json({ message: "Hi!" });
});

const constructorMethod = (app: Application) => {
  app.use('/', router);
  app.use(/(.*)/, (req: Request, res: Response) => {
    return res.status(404).json({error: 'Not found'});
  });
};
export default constructorMethod;

