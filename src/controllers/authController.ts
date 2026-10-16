import { Request, Response } from "express";
import { success } from "../utils/apiResponse";
import * as authService from "../services/authService";

export async function login(request: Request, response: Response) {
  const result = await authService.login(request.body.email, request.body.password);
  return response.json(success(result, "Login successful"));
}

export async function register(request: Request, response: Response) {
  const result = await authService.register(
    request.body.name,
    request.body.email,
    request.body.password,
    request.body.invite,
  );
  return response.status(201).json(success(result, "Registration created"));
}

export async function hubProvision(request: Request, response: Response) {
  const result = await authService.hubProvision(
    request.body.name,
    request.body.email,
    request.body.role,
  );
  return response.json(success(result, "HUB access provisioned"));
}

export async function hubExistingAccount(request: Request, response: Response) {
  const result = await authService.hubExistingAccount(request.body.email);
  return response.json(success(result, "Existing account found"));
}

export async function changePassword(request: Request, response: Response) {
  const result = await authService.changePassword(request.user!.id, request.body.password);
  return response.json(success(result, "Password changed"));
}

export async function me(request: Request, response: Response) {
  const result = await authService.me(request.user!.id);
  return response.json(success(result));
}

export async function updateProfile(request: Request, response: Response) {
  const result = await authService.updateProfile(request.user!.id, request.body);
  return response.json(success(result, "Perfil atualizado"));
}
