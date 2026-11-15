# Auth & access control (Member 2)

Every route in the app is protected by three global guards (registered in `auth.module.ts`):

1. **JwtAuthGuard**: the request needs a valid `access_token` httpOnly cookie. Without one: `401` with `code: AUTH_REQUIRED` (or `TOKEN_EXPIRED`).
2. **RolesGuard**: enforces `@Roles(...)`.
3. **ModeratorGuard**: enforces `@ModeratorOf('hotel' | 'airline')`.

## What you need in your controllers

| Need | Use |
|---|---|
| Guests can call the route | `@Public()` from `common/decorators/public.decorator` |
| Only some roles | `@Roles(Role.ADMIN)`, `@Roles(Role.HOTEL_MODERATOR)`, ... |
| Moderator may touch only their own hotel/airline, and the route's `:id` (or `:hotelId` / `:airlineId`) **is** that provider id | `@Roles(Role.HOTEL_MODERATOR)` + `@ModeratorOf('hotel')` |
| Provider id comes from the database (e.g. a flight's airline) | `assertModeratorOf(user, 'airline', flight.airlineId)` from `auth/utils/moderator.util` |
| Owner-only resource (bookings, private itineraries) | `assertOwner(resource.userId, user.id)` from `common/utils/ownership.util` (answers 404) |
| The current user | `@CurrentUser() user: AuthUser` (`import type { AuthUser } from '../auth/interfaces/auth-user.interface'`) |

`AuthUser` has: `_id`, `id` (string), `email`, `fullName`, `role`, `accountStatus`, `providerType`, `providerId` (string), `mustChangePassword`, `preferredCurrency`.

On `@Public()` routes `user` is set when the visitor is logged in and `undefined` for guests, so you can still show hidden content to its author or to admins.

**Webhooks and other server-to-server routes must be `@Public()`** (for example `POST /api/payments/webhook`).

## Testing in Swagger

Call `POST /api/auth/login` in Swagger (`http://localhost:3000/api/docs`). The browser stores the cookies and sends them with every following request, so nothing has to be pasted into "Authorize".
Seeded admin: `ADMIN_EMAIL` / `ADMIN_PASSWORD` from your `.env`.

## Account status (ACC-12, ACC-15, ACC-16)

`user.accountStatus` is `ACTIVE`, `SUSPENDED` (by an admin) or `DEACTIVATED` (by the user).
Content owners: hide posts and public itineraries of `DEACTIVATED` users and show their comments/reviews as "Deleted user". Content of `SUSPENDED` users stays visible.