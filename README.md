# login_server
Ecosystem login server

## Features
* Allows a user to register and login to a particular ecosystem of apps
* Post-login redirect
* Branding to mimic the target app

## User Experiences
* Click "login" from an app
  * if they have JWT the app gets credentials and handles them
  * if they aren't authenticated then they get the login flow, after which they're redirected to the app
