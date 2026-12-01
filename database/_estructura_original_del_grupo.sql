create database Gestion_Examenes;
use Gestion_Examenes;


create table Grupo
(
    Id_Grupo varchar(3) not null primary key,
    Paralelo char not null,
	Cantidad_Alumnos int default null
);

create table Alumno
(
    Matricula varchar(12) primary key,
    Nombre varchar(70) not null,
    CI varchar(10) not null unique,
    Id_Grupo varchar(3) not null,
    foreign key(Id_Grupo) references Grupo(Id_Grupo)
);

create table Examen
(
    Nro_Examen varchar(3) primary key,
    Nro_Preguntas int not null,
    Fecha date not null,
	constraint Numero_Preguntas check(Nro_Preguntas > 0)
);

create table Alumno_Examen
(
    Matricula varchar(12) not null,
    Nro_Examen varchar(3) not null,
    Nota decimal(5,2) not null,
    primary key(Matricula, Nro_Examen),
    foreign key(Matricula) references Alumno(Matricula),
    foreign key(Nro_Examen) references Examen(Nro_Examen),
	constraint Nota_Examen check(Nota >= 0 and Nota <= 100)
);

create table Practica
(
    Cod_Practica varchar(3) primary key,
    Titulo varchar(100) not null,
    Grado_Dificultad varchar(20),
    Modalidad varchar(10) not null,
	constraint Modalidad_Practica check(Modalidad in('individual', 'grupal')),
	constraint Dificultad_Practica check(Grado_Dificultad in('facil', 'medio', 'dificil'))
);

create table Alumno_Practica
(
    Matricula varchar(12) not null,
    Cod_Practica varchar(3) not null,
    Fecha date not null,
    Nota decimal(5,2) not null,
    primary key(Matricula, Cod_Practica, Fecha),
    foreign key(Matricula) references Alumno(Matricula),
    foreign key(Cod_Practica) references Practica(Cod_Practica),
	constraint Nota_Practica check(Nota >= 0 and Nota <= 100)
);

create table Profesor
(
    DNI varchar(10) primary key,
    Nombre varchar(60) not null,
    Telefono varchar(8) not null
);

create table Profesor_Practica
(
    DNI varchar(10) not null,
    Cod_Practica varchar(3) not null,
    Fecha_Diseño date not null,
    primary key(DNI, Cod_Practica),
    foreign key(DNI) references Profesor(DNI),
    foreign key(Cod_Practica) references Practica(Cod_Practica)
);




