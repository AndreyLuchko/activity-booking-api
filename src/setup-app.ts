import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * App-wide setup shared by main.ts and the e2e tests,
 * so tests run with exactly the same validation as the real server.
 */
export function setupApp(app: INestApplication): void {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip properties that have no decorator in the DTO
      forbidNonWhitelisted: true, // ...or rather reject the request with 400
      transform: true, // turn plain JSON into DTO class instances (and "5" into 5 for typed query params)
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Activity Booking API')
    .setDescription('REST API for booking yachts, diving and tours')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
}
