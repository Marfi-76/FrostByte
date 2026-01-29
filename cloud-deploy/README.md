# Cloud Deployment Guide

This directory contains configuration files for deploying Valerix services to the cloud.

## Kubernetes (`/kubernetes`)
Manifests for deploying the application services to a generic Kubernetes cluster.

**Usage:**
```bash
kubectl apply -f kubernetes/services.yaml
kubectl apply -f kubernetes/frontend.yaml
```

## Terraform (`/terraform`)
Infrastructure-as-Code scripts to provision a GKE cluster and Cloud SQL instance on Google Cloud Platform.

**Usage:**
```bash
cd terraform
terraform init
terraform apply
```
