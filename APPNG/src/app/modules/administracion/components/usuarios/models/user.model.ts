export interface ApiResponse<T> {
  codigo: string | null;
  msg: string | null;
  body: T | null;
}

export interface UserProfile {
  id: number;
  nombre: string;
}

export interface User {
  idUsuario: number;
  usuario: string;
  idPerfil: number | null;
  nombreUsuario: string | null;
  aPaternoUsuario: string | null;
  aMaternoUsuario: string | null;
  secret: null;
  estatus: string;
  email: string | null;
  personId: string | null;
}

export interface UserUpdateRequest {
  idPerfil: number;
  nombreUsuario: string | null;
  apaternoUsuario: string | null;
  amaternoUsuario: string | null;
  estatus: string;
  email: string | null;
  personId: string | null;
  secret: null;
}

export interface UserPasswordRequest {
  usuario: string;
  contrasenaactual: string;
  contrasenanueva: string;
  contrasenadoble: string;
}

export interface UserCreateRequest {
  usuario: string;
  idPerfil: number;
  nombreUsuario: string | null;
  paterno: string | null;
  materno: string | null;
  usrsctr: string;
  estatus: string;
  email: string | null;
  personId: string | null;
}

export interface UserResponse {
  idUsuario: number;
  usuario: string;
  idPerfil: number | null;
  nombreUsuario: string | null;
  apaternoUsuario?: string | null;
  amaternoUsuario?: string | null;
  aPaternoUsuario?: string | null;
  aMaternoUsuario?: string | null;
  estatus: string;
  email: string | null;
  personId: string | null;
}
