FROM nginxinc/nginx-unprivileged:1.27-alpine

ENV TZ="Asia/Seoul"

COPY ./security-headers.conf /etc/nginx/security-headers.conf
COPY ./nginx.conf /etc/nginx/nginx.conf
COPY ./dist /var/www/html

EXPOSE 8080
