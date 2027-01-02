terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

variable "vpc_id" { type = string }
variable "alb_subnets" { type = set(string) }
variable "app_subnets" { type = set(string) }
variable "db_subnets" { type = set(string) }
variable "runtime_egress_sg" { type = string }
variable "origin_sg" { type = string }
variable "certificate_arn" { type = string }
variable "task_definition_arn" { type = string }

# --- VPC
data "aws_vpc" "shared" {
  id = var.vpc_id
}

# --- ALB
resource "aws_security_group" "alb" {
  vpc_id = data.aws_vpc.shared.id
}

resource "aws_lb" "edge" {
  internal           = true
  load_balancer_type = "application"
  subnets            = var.alb_subnets
  security_groups    = [aws_security_group.alb.id]
}

resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id            = aws_security_group.alb.id
  referenced_security_group_id = var.origin_sg
  ip_protocol                  = "tcp"
  from_port                    = 443
  to_port                      = 443
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.edge.arn
  port              = 443
  protocol          = "HTTPS"
  certificate_arn   = var.certificate_arn

  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "text/plain"
      status_code  = "404"
    }
  }
}

# --- ROUTE
resource "aws_lb_target_group" "api" {
  vpc_id      = data.aws_vpc.shared.id
  target_type = "ip"
  port        = 8080
  protocol    = "HTTP"

  health_check {
    path = "/health"
  }
}

resource "aws_lb_listener_rule" "api" {
  listener_arn = aws_lb_listener.https.arn
  priority     = 100
  condition {
    host_header {
      values = ["api.example.com"]
    }
  }
  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

# --- ECS
resource "aws_ecs_cluster" "apps" { name = "example-apps" }

resource "aws_security_group" "app" {
  vpc_id = data.aws_vpc.shared.id
}

resource "aws_ecs_service" "api" {
  name            = "example-api"
  cluster         = aws_ecs_cluster.apps.arn
  task_definition = var.task_definition_arn
  launch_type     = "FARGATE"
  desired_count   = 2

  network_configuration {
    subnets          = var.app_subnets
    security_groups  = [aws_security_group.app.id, var.runtime_egress_sg]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 8080
  }

  depends_on = [aws_lb_listener_rule.api]
}

resource "aws_vpc_security_group_egress_rule" "to_app" {
  security_group_id            = aws_security_group.alb.id
  referenced_security_group_id = aws_security_group.app.id
  ip_protocol                  = "tcp"
  from_port                    = 8080
  to_port                      = 8080
}

resource "aws_vpc_security_group_ingress_rule" "from_alb" {
  security_group_id            = aws_security_group.app.id
  referenced_security_group_id = aws_security_group.alb.id
  ip_protocol                  = "tcp"
  from_port                    = 8080
  to_port                      = 8080
}

# --- RDS
resource "aws_security_group" "db" {
  vpc_id = data.aws_vpc.shared.id
}

resource "aws_db_subnet_group" "private" {
  subnet_ids = var.db_subnets
}

resource "aws_db_instance" "pg" {
  engine                      = "postgres"
  instance_class              = "db.t4g.micro"
  allocated_storage           = 20
  storage_encrypted           = true
  username                    = "exampleadmin"
  manage_master_user_password = true
  publicly_accessible         = false
  db_subnet_group_name        = aws_db_subnet_group.private.name
  vpc_security_group_ids      = [aws_security_group.db.id]
}

resource "aws_vpc_security_group_egress_rule" "to_db" {
  security_group_id            = aws_security_group.app.id
  referenced_security_group_id = aws_security_group.db.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

resource "aws_vpc_security_group_ingress_rule" "from_app" {
  security_group_id            = aws_security_group.db.id
  referenced_security_group_id = aws_security_group.app.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}
