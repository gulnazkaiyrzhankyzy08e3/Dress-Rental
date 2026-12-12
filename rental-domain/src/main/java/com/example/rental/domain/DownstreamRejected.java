package com.example.rental.domain;

public class DownstreamRejected extends RuntimeException {

    public DownstreamRejected(String message) {
        super(message);
    }
}